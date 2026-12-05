// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import {Ownable2StepUpgradeable} from "@openzeppelin/contracts-upgradeable/access/Ownable2StepUpgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts/proxy/utils/UUPSUpgradeable.sol";
import {ReentrancyGuard as ReentrancyGuardUpgradeable} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title GroupFund
 * @notice Quỹ bạn bè bằng USDC sáu chữ số thập phân trên Arc Testnet (5042002).
 * @custom:upgrade-strategy UUPS; onlyOwner plus scheduled implementation and 2-day delay; ERC-7201 storage
 * @dev Giả định bảo mật
 * - Chỉ dành cho testnet, không dùng tiền thật. Owner có thể thay logic và lấy tiền của mọi quỹ
 *   sau hai ngày; nên dùng multisig. Thời gian chờ không bảo vệ người không thể phản ứng kịp.
 * - Admin đổi mã mời, kick, đóng quỹ, không được tự chi tiền. Chuyển admin là một bước cho
 *   thành viên hiện tại, không cần người nhận xác nhận; đây là giả định được chấp nhận.
 *   Chỉ mời địa chỉ lúc tạo quỹ; sau đó dùng mã mời. Rời/kick dùng chung quyết toán cả sau đóng:
 *   trả nợ từ tiền gửi rồi chia pool theo tiền gửi đủ tuổi.
 *   Nạp/tham gia chưa đủ 7 ngày mất phần pool khi rời hoặc bị loại; pool ở lại cho người khác.
 * - Đa số có thể chi toàn quỹ và đổi luật để phạt thiểu số; phải tin nhóm, mức phạt luôn bị chặn.
 * - Blockhash không phải VRF: người tạo khối có thể thiên lệch; người chốt muộn có thể chọn thời điểm
 *   fallback blockhash(block.number - 1). Trần 100 USDC chỉ hạn chế thiệt hại, không tạo ngẫu nhiên an toàn.
 * - Sau 72 giờ mọi thành viên có thể commit thay người bị tố; frontend nên chốt ngay sau hai khối.
 * - Khởi tạo chỉ nhận token có mã và decimals() trả 6; kiểm tra này không bảo đảm token an toàn.
 *   USDC phải chuẩn, không rebase, không phí gửi ra. Tiền nạp ghi nhận theo chênh lệch thực nhận.
 *   Nhà phát hành có thể chặn proxy hoặc người nhận, làm giao dịch hoàn tác và đóng băng mọi quỹ.
 * - Tiền chuyển thẳng đến proxy không thuộc quỹ nào và không thể cứu; không rescue, sweep hay pause.
 * - Mã mời lộ khi sử dụng, người theo dõi mempool có thể chiếm chỗ. Không có chữ ký ngoài chuỗi.
 * - Timestamp dùng cho các cửa sổ ngày/giờ và nâng cấp 2 ngày; chấp nhận sai lệch vài phút.
 * - Cùng người báo/bị cáo phải cách nhau 7 ngày. Trên mỗi bị cáo, Voting chỉ chặn rời tối đa 48 giờ,
 *   sau đó ít nhất 3 ngày báo mới không kéo dài openUntil; vụ mới vẫn được bỏ phiếu/xác nhận.
 *   Vụ Confirmed/Spinning vẫn chặn rời; cửa sổ tự do không miễn nợ hoặc thời gian ở tối thiểu.
 * - Frontend/RPC không được tin để cấp quyền hoặc chọn kết quả; chỉ approve đúng lượng tiền nạp.
 * - Một lỗi ảnh hưởng nhiều quỹ; nâng cấp tương lai chỉ nối thêm trường, không đổi thứ tự, kiểu hay xóa trường.
 * - Bản tối ưu này đổi layout (bỏ closeShare, createdAt, pendingAdmin; thêm exitFreeFrom/rejoinAfter):
 *   chỉ dùng trước triển khai, không nâng cấp proxy đã có dữ liệu từ bất kỳ layout cũ nào.
 * - createdAt lấy từ timestamp khối chứa FundCreated/CaseReported/RuleProposed/SpendProposed.
 *   Lời mời đọc MemberInvited và xóa khi MemberJoined; phiếu đọc các events *Voted.
 *   Quyền bỏ phiếu snapshot còn phải xét lần tham gia, trạng thái, hạn và nợ; không chỉ thiếu event.
 *   Chi chỉ chụp cử tri không nợ, ngưỡng quá nửa số này; lúc bỏ phiếu vẫn phải không nợ.
 *   Luật và vụ phạt giữ nguyên cử tri. getMember trả thêm exitFreeFrom; getFund trả mảng members.
 * - Tên quỹ, mục tiêu, luật, mô tả, ghi chú và lý do chỉ có trong events; views không trả văn bản.
 *   textHash = keccak256(abi.encode(name, description)); voteRule cung cấp lại văn bản đúng hash.
 * - Mục tiêu chỉ để hiển thị. Không hỗ trợ token khác, tiền native, lợi suất hoặc giải cứu khẩn cấp.
 * - Mọi thay đổi thành viên và đóng quỹ tăng membershipEpoch, vô hiệu đề xuất chi/luật cũ;
 *   chỉ được hủy/đóng đề xuất cũ, vụ phạt không phụ thuộc epoch chung.
 *   Rời/kick phải chờ 7 ngày mới tham gia lại; tự rời quỹ mở phải ở đủ 1 ngày.
 *   Mã mời mở cùng nhiều địa chỉ mới vẫn cho phép phá đề xuất tối đa một lần mỗi địa chỉ mỗi ngày;
 *   admin nên thu hồi mã khi nhóm đã hình thành; giới hạn này không loại bỏ Sybil.
 * - Confirmed/Spinning chặn cả kick và leave, kể cả quỹ đóng; phải commit/chốt để thu phạt trước.
 *   Commit vẫn cần là thành viên; sau 72 giờ thành viên khác được commit thay, chốt dành cho mọi người.
 * - Quỹ đóng cho leave (kể cả admin), bỏ thời gian ở tối thiểu và chặn do Voting, không bỏ chặn
 *   Confirmed/Spinning. Commit/chốt vẫn hoạt động; báo vụ, bỏ phiếu, nạp và chi vẫn chỉ ở quỹ mở.
 *   Nợ còn lại không chặn leave sau đóng. Không còn claimAfterClose, dùng event MemberLeft.
 * - closeExpired(id, kind, itemId) thay ba hàm đóng hết hạn; chỉ dùng khi quỹ mở, ai cũng gọi được.
 *   Vụ Voting phải hết hạn; đề xuất luật/chi lỗi thời được đóng ngay, còn mới phải chờ hết hạn.
 * - Pool quyết toán tại lúc nhận; nếu quỹ đóng không còn tiền gửi đủ tuổi thì chia đều người chưa nhận.
 *   Nợ còn lại của người kick/nhận sau đóng không lấy tiền người khác; thứ tự nhận có thể ảnh hưởng phần chia.
 * - minDeposit bằng không cho phép tham gia không nạp; deposit vẫn phải dương và đặt lại tuổi tiền gửi.
 * - Tối đa 20 luật hoạt động, 40 ô lịch sử; băm luật dùng bộ đếm activeRules và vòng lặp hữu hạn.
 */
contract GroupFund is Initializable, Ownable2StepUpgradeable, UUPSUpgradeable, ReentrancyGuardUpgradeable {
    using SafeERC20 for IERC20;

    enum FundStatus { Open, Closed }
    enum RuleKind { Add, Edit, Remove }
    enum ProposalStatus { Pending, Applied, Rejected }
    enum CaseStatus { Voting, Confirmed, Rejected, Spinning, Fined }
    enum SpendStatus { Pending, Executed, Rejected, Cancelled }
    enum VoteKind { Case, Rule, Spend }

    struct CreateParams {
        string name;
        string goalName;
        uint128 goalAmount;
        uint8 maxMembers;
        bool allowWaive;
        uint128 minDeposit;
        uint128 fineCap;
        bytes32 inviteHash;
    }
    struct RuleInput { string name; string description; uint128 minFine; uint128 maxFine; }
    struct Member {
        bool joined;
        uint128 deposit;
        uint128 contributed;
        uint128 debt;
        uint128 finesPaid;
        uint256 fineCount;
        uint256 openCases;
        uint64 joinedAt;
        uint64 vestFrom;
        uint64 openUntil;
        uint32 confirmedCases;
        uint64 exitFreeFrom;
    }
    /// @notice Cam kết văn bản, không lưu chuỗi trên chuỗi.
    struct RuleTerms { uint128 minFine; uint128 maxFine; bytes32 textHash; }
    struct Rule {
        uint128 minFine;
        uint128 maxFine;
        bool active;
        uint128 totalFined;
        uint256 timesFined;
        bytes32 textHash;
    }
    struct BallotView {
        uint64 deadline;
        uint8 yes;
        uint8 no;
        uint8 needed;
        uint8 eligible;
    }
    struct Ballot {
        mapping(address => bool) voted;
        mapping(address => uint256) voterEpoch;
    }
    struct CaseView {
        address accused;
        address reporter;
        uint256 ruleId;
        uint128 minFine;
        uint128 maxFine;
        bool allowWaive;
        uint64 confirmedAt;
        BallotView ballot;
        CaseStatus status;
        uint256 commitBlock;
        uint8 outcome;
        uint128 fine;
    }
    struct RuleProposalView {
        address proposer;
        RuleKind kind;
        uint256 ruleId;
        RuleTerms rule;
        BallotView ballot;
        ProposalStatus status;
    }
    struct SpendView {
        address proposer;
        address recipient;
        uint128 amount;
        BallotView ballot;
        SpendStatus status;
    }
    struct Case {
        CaseView data;
        Ballot ballot;
        uint256 accusedEpoch;
    }
    struct RuleProposal { RuleProposalView data; Ballot ballot; uint32 membershipEpoch; }
    struct Spend { SpendView data; Ballot ballot; uint32 membershipEpoch; }
    struct Fund {
        uint128 goalAmount;
        address admin;
        FundStatus status;
        uint8 maxMembers;
        bool allowWaive;
        uint128 minDeposit;
        uint128 fineCap;
        bytes32 inviteHash;
        uint128 pool;
        uint128 totalDeposits;
        uint256 rulesVersion;
        bytes32 rulesHash;
        address[] members;
        mapping(address => Member) member;
        mapping(address => bool) invited;
        Rule[] rules;
        uint256 ruleProposalCount;
        mapping(uint256 => RuleProposal) ruleProposals;
        uint256 caseCount;
        mapping(uint256 => Case) cases;
        uint256 spendCount;
        mapping(uint256 => Spend) spends;
        // Trường phụ trợ: chỉ mục O(1), thế hệ tham gia; layout chưa triển khai.
        mapping(address => uint256) memberIndexPlusOne;
        mapping(address => uint256) memberEpoch;
        uint32 membershipEpoch;
        uint8 activeRules;
        mapping(address => mapping(address => uint64)) lastReport;
        mapping(address => uint64) rejoinAfter;
    }
    /// @custom:storage-location erc7201:lucky365.storage.GroupFund
    struct Layout {
        IERC20 usdc;
        uint256 fundCount;
        mapping(uint256 => Fund) funds;
        mapping(address => uint256[]) fundsOf;
        mapping(address => mapping(uint256 => uint256)) fundIndexPlusOne;
        address pendingImplementation;
        uint64 upgradeReadyAt;
    }
    struct FundView {
        uint128 goalAmount;
        address admin;
        FundStatus status;
        uint8 maxMembers;
        bool allowWaive;
        uint128 minDeposit;
        uint128 fineCap;
        bytes32 inviteHash;
        uint128 pool;
        uint128 totalDeposits;
        uint256 rulesVersion;
        bytes32 rulesHash;
        uint256 memberCount;
        uint256 ruleCount;
        uint256 ruleProposalCount;
        uint256 caseCount;
        uint256 spendCount;
        uint32 membershipEpoch;
        uint8 activeRules;
        address[] members;
    }

    error StaleProposal(uint256 fundId, uint256 itemId);
    error ReportCooldown(uint256 fundId, uint64 retryAt);
    error ZeroAddress();
    /// @notice Missing fund or item; item identity follows the called function's arguments.
    error NotFound(uint256 fundId);
    error WrongStatus(uint256 fundId, uint8 actual);
    error NotMember(uint256 fundId, address account);
    error NotAdmin(uint256 fundId);
    error InvalidToken();
    error RejoinCooldown(uint256 fundId, uint64 retryAt);
    error AlreadyMember(uint256 fundId, address account);
    /// @notice Invalid requested count, or current count when the fund is full.
    error InvalidMemberCount(uint256 count);
    error InvalidName(uint256 length);
    error TextTooLong(uint256 length);
    error InvalidAmount(uint256 amount);
    error InvalidFineRange();
    error InvalidRuleCount(uint256 count);
    error RuleNotActive(uint256 fundId, uint256 ruleId);
    error NotInvited(uint256 fundId);
    error DuplicateInvitee();
    error InvalidInviteCode();
    error RulesChanged(uint256 fundId);
    error MinimumDeposit(uint256 received, uint128 minimum);
    error DebtOutstanding(uint256 fundId, uint128 debt);
    error OpenCases(uint256 fundId, uint256 count);
    error AdminCannotExit();
    error VoteExpired(uint256 fundId, uint64 deadline);
    error AlreadyVoted(uint256 fundId, uint256 itemId);
    error NotEligible(uint256 fundId, uint256 itemId);
    error SelfReport();
    error NotAccused();
    error TooEarly(uint256 required);
    error InsufficientVotes(uint256 fundId, uint256 spendId);
    error InsufficientBalance(uint256 fundId, uint256 available);
    error InvalidRecipient(address recipient);
    error NotProposer(uint256 fundId, uint256 spendId);
    error TimestampOverflow();
    error UpgradeNotScheduled();
    error UpgradeNotReady(uint64 readyAt);
    error UpgradeMismatch(address scheduled);
    error InvalidImplementation();
    error RenounceDisabled();

    event FundCreated(uint256 indexed fundId, address indexed creator, bytes32 rulesHash, string name, string goalName);
    event MemberInvited(uint256 indexed fundId, address indexed member);
    event InviteCodeChanged(uint256 indexed fundId, bytes32 inviteHash);
    event MemberJoined(uint256 indexed fundId, address indexed member, bytes32 rulesHash, uint128 received);
    event Deposited(uint256 indexed fundId, address indexed member, uint128 received, uint128 depositBalance);
    event DebtRepaid(uint256 indexed fundId, address indexed member, uint128 paid, uint128 remaining);
    event MemberLeft(uint256 indexed fundId, address indexed member, uint128 refund);
    event MemberKicked(uint256 indexed fundId, address indexed member, uint128 refund);
    event FundClosed(uint256 indexed fundId, address indexed admin);
    event AdminChanged(uint256 indexed fundId, address indexed previous, address indexed current);
    event RuleDefined(uint256 indexed fundId, uint256 indexed ruleId, string name, string description);
    event RuleProposed(uint256 indexed fundId, uint256 indexed proposalId, address indexed proposer, RuleKind kind, uint256 ruleId, RuleInput rule);
    event RuleVoted(uint256 indexed fundId, uint256 indexed proposalId, address indexed voter, bool support);
    event RuleApplied(uint256 indexed fundId, uint256 indexed proposalId, bytes32 rulesHash, uint256 version);
    event Rejected(uint256 indexed fundId, VoteKind kind, uint256 indexed itemId);
    event CaseReported(uint256 indexed fundId, uint256 indexed caseId, address indexed accused, address reporter, uint256 ruleId, string note);
    event CaseVoted(uint256 indexed fundId, uint256 indexed caseId, address indexed voter, bool support);
    event CaseConfirmed(uint256 indexed fundId, uint256 indexed caseId, address indexed confirmer);
    event SpinCommitted(uint256 indexed fundId, uint256 indexed caseId, address indexed committer, uint256 commitBlock);
    event SpinFinalized(uint256 indexed fundId, uint256 indexed caseId, uint8 outcome, uint128 fine, bool fallbackUsed);
    event FineApplied(uint256 indexed fundId, uint256 indexed caseId, address indexed accused, uint128 paid, uint128 debtAdded);
    event SpendProposed(uint256 indexed fundId, uint256 indexed spendId, address indexed proposer, address recipient, uint128 amount, string reason);
    event SpendVoted(uint256 indexed fundId, uint256 indexed spendId, address indexed voter, bool support);
    event SpendExecuted(uint256 indexed fundId, uint256 indexed spendId, address indexed executor);
    event SpendCancelled(uint256 indexed fundId, uint256 indexed spendId, address indexed proposer);
    event UpgradeScheduled(address indexed newImplementation, uint64 readyAt);
    event UpgradeCancelled(address indexed newImplementation);

    // ERC-7201: keccak256(abi.encode(uint256(keccak256("lucky365.storage.GroupFund")) - 1)) & ~bytes32(uint256(0xff)).
    bytes32 private constant STORAGE_LOCATION =
        0x7519932c79d3810cba7c874147012b54368aa0f7658df186aa7d9d4b34d8bf00;
    uint256 public constant MAX_MEMBERS = 10;
    uint256 public constant MAX_RULES = 20;
    uint256 public constant MAX_RULE_SLOTS = 40;
    uint256 public constant VEST_PERIOD = 7 days;
    uint256 public constant REPORT_COOLDOWN = 7 days;
    uint128 public constant MAX_FINE_CAP = 100_000_000;
    uint256 public constant SLOTS = 8;
    uint256 public constant MAX_PAGE = 50;
    uint256 public constant CASE_VOTE_WINDOW = 48 hours;
    uint256 public constant EXIT_WINDOW = 3 days;
    uint256 public constant REJOIN_COOLDOWN = 7 days;
    uint256 public constant MIN_STAY = 1 days;
    uint256 public constant SPIN_GRACE = 72 hours;
    uint256 public constant PROPOSAL_WINDOW = 7 days;
    uint256 public constant UPGRADE_DELAY = 2 days;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() { _disableInitializers(); }

    /// @notice Khởi tạo nguyên tử qua proxy, đặt token và owner một lần.
    function initialize(address usdc_, address owner_) external initializer {
        if (usdc_.code.length == 0) revert InvalidToken();
        (bool ok, bytes memory data) = usdc_.staticcall(abi.encodeCall(IERC20Metadata.decimals, ()));
        if (!ok || data.length < 32 || abi.decode(data, (uint256)) != 6) revert InvalidToken();
        if (owner_ == address(0)) revert ZeroAddress();
        __Ownable_init(owner_);
        __Ownable2Step_init();
        _layout().usdc = IERC20(usdc_);
    }

    /// @notice Tạo quỹ, đồng ý luật ban đầu và nạp tối thiểu theo lượng thực nhận.
    function createFund(CreateParams calldata params, RuleInput[] calldata rules, address[] calldata invitees, uint256 amount)
        external nonReentrant returns (uint256 id)
    {
        _name(params.name);
        _name(params.goalName);
        if (params.maxMembers < 2 || params.maxMembers > MAX_MEMBERS) revert InvalidMemberCount(params.maxMembers);
        if (params.fineCap > MAX_FINE_CAP) revert InvalidFineRange();
        if (rules.length == 0 || rules.length > MAX_RULES) revert InvalidRuleCount(rules.length);
        if (invitees.length > MAX_MEMBERS) revert InvalidMemberCount(invitees.length);
        id = ++_layout().fundCount;
        Fund storage f = _layout().funds[id];
        _initFund(f, params);
        _initRules(f, id, rules);
        emit FundCreated(id, msg.sender, f.rulesHash, params.name, params.goalName);
        for (uint256 i; i < invitees.length; ++i) {
            address account = invitees[i];
            if (account == address(0)) revert ZeroAddress();
            if (account == msg.sender || f.invited[account]) revert DuplicateInvitee();
            f.invited[account] = true;
            emit MemberInvited(id, account);
        }
        if (params.inviteHash != bytes32(0)) emit InviteCodeChanged(id, params.inviteHash);
        _join(f, id, f.rulesHash, amount);
    }

    /// @notice Admin đặt hash mã bí mật hoặc xóa bằng hash không.
    function setInviteCode(uint256 id, bytes32 hash) external {
        Fund storage f = _adminFund(id);
        if (hash != bytes32(0)) _room(f);
        f.inviteHash = hash;
        emit InviteCodeChanged(id, hash);
    }

    /// @notice Người được mời tham gia với hash luật hiện tại và tiền nạp tối thiểu.
    function join(uint256 id, bytes32 rulesHash, uint256 amount) external nonReentrant {
        Fund storage f = _openFund(id);
        if (!f.invited[msg.sender]) revert NotInvited(id);
        _join(f, id, rulesHash, amount);
    }

    /// @notice Tham gia bằng mã bí mật; keccak256(code) phải khớp hash được lưu.
    function joinWithCode(uint256 id, bytes calldata code, bytes32 rulesHash, uint256 amount) external nonReentrant {
        Fund storage f = _openFund(id);
        if (f.inviteHash == bytes32(0) || keccak256(code) != f.inviteHash) revert InvalidInviteCode();
        _join(f, id, rulesHash, amount);
    }

    /// @notice Nạp tiền, trả nợ trước rồi mới tăng tiền gửi riêng.
    function deposit(uint256 id, uint256 amount) external nonReentrant {
        Fund storage f = _memberFund(id);
        _credit(f, id, msg.sender, _pull(amount));
    }

    /// @notice Rời quỹ mở sau một ngày, hết nợ; Confirmed/Spinning luôn chặn rời cả khi quỹ đóng.
    /// @dev Quỹ đóng bỏ chặn admin, thời gian ở tối thiểu và Voting; vẫn quyết toán nợ từ tiền gửi.
    function leave(uint256 id) external nonReentrant {
        Fund storage f = _fund(id);
        _requireMember(f, id, msg.sender);
        Member storage m = f.member[msg.sender];
        if (f.status == FundStatus.Open) {
            if (msg.sender == f.admin) revert AdminCannotExit();
            _expired(m.joinedAt + uint64(MIN_STAY));
            if (m.openCases != 0 && block.timestamp < m.openUntil)
                revert OpenCases(id, m.openCases);
        }
        _noConfirmed(m, id);
        uint128 refund = _u128(_settleExit(f, id, msg.sender));
        if (f.status == FundStatus.Open) _noDebt(m, id, msg.sender);
        emit MemberLeft(id, msg.sender, refund);
    }

    /// @notice Admin kick người khác khi không có Confirmed/Spinning; trả tiền gửi ròng và pool đủ tuổi.
    /// @dev Vụ Voting cũ không thu phạt sau khi bị kick; vụ đã xác nhận phải chốt trước khi kick.
    function kick(uint256 id, address account) external nonReentrant {
        Fund storage f = _adminFund(id);
        _requireMember(f, id, account);
        if (account == f.admin) revert AdminCannotExit();
        _noConfirmed(f.member[account], id);
        emit MemberKicked(id, account, _u128(_settleExit(f, id, account)));
    }

    /// @notice Admin đóng quỹ và vô hiệu đề xuất; thành viên tự quyết toán khi nhận tiền.
    function closeFund(uint256 id) external {
        Fund storage f = _adminFund(id);
        f.status = FundStatus.Closed;
        ++f.membershipEpoch;
        emit FundClosed(id, msg.sender);
    }

    /// @notice Admin chuyển quyền ngay cho một thành viên hiện tại của quỹ mở.
    function transferAdmin(uint256 id, address newAdmin) external {
        Fund storage f = _adminFund(id);
        _requireMember(f, id, newAdmin);
        emit AdminChanged(id, f.admin, newAdmin);
        f.admin = newAdmin;
    }

    /// @notice Đề xuất luật; không tự bỏ phiếu, danh sách cử tri và ngưỡng được chụp tại đây.
    function proposeRule(uint256 id, RuleKind kind, uint256 ruleId, RuleInput calldata rule)
        external returns (uint256 pid)
    {
        Fund storage f = _memberFund(id);
        if (kind == RuleKind.Add) {
            _ruleRoom(f);
        } else {
            _activeRule(f, id, ruleId);
        }
        // Remove không dùng payload nhưng vẫn giới hạn mọi văn bản nhận vào.
        if (kind != RuleKind.Remove) _validateRule(rule, f.fineCap);
        else { _boundedName(rule.name); _text(rule.description); }
        pid = ++f.ruleProposalCount;
        RuleProposal storage p = f.ruleProposals[pid];
        p.data.proposer = msg.sender;
        p.data.kind = kind;
        p.data.ruleId = ruleId;
        if (kind != RuleKind.Remove)
            p.data.rule = RuleTerms(rule.minFine, rule.maxFine, _textHash(rule.name, rule.description));
        p.membershipEpoch = f.membershipEpoch;
        _startBallot(f, p.data.ballot, p.ballot, address(0), PROPOSAL_WINDOW, false);
        emit RuleProposed(id, pid, msg.sender, kind, ruleId, rule);
    }

    /// @notice Cử tri ban đầu bỏ phiếu; cung cấp văn bản đúng hash để phát RuleDefined khi áp dụng.
    /// @dev Remove nhận hai chuỗi rỗng. Add/Edit luôn kiểm hash, không tin văn bản do frontend chọn.
    function voteRule(uint256 id, uint256 pid, bool support, string calldata name, string calldata description) external {
        Fund storage f = _memberFund(id);
        RuleProposal storage p = _ruleProposal(f, id, pid);
        _checkStatus(id, uint8(p.data.status), uint8(ProposalStatus.Pending));
        _fresh(f, p.membershipEpoch, id, pid);
        if (p.data.kind != RuleKind.Remove) {
            _name(name); _text(description);
            bytes32 supplied = _textHash(name, description);
            if (supplied != p.data.rule.textHash) revert RulesChanged(id);
        } else { _boundedName(name); _text(description); }
        int8 decision = _castVote(f, p.data.ballot, p.ballot, id, pid, support);
        emit RuleVoted(id, pid, msg.sender, support);
        if (decision > 0) {
            if (_applyRule(f, id, pid, p)) _emitRuleDefined(id, p.data.ruleId, name, description);
        } else if (decision < 0) _rejectRule(id, pid, p);
    }

    /// @notice Báo vi phạm; người báo tự bỏ phiếu thuận, bị cáo không thuộc cử tri.
    function reportViolation(uint256 id, address accused, uint256 ruleId, string calldata note)
        external returns (uint256 cid)
    {
        Fund storage f = _memberFund(id);
        if (f.members.length < 2) revert InvalidMemberCount(f.members.length);
        if (accused == msg.sender) revert SelfReport();
        _requireMember(f, id, accused);
        _text(note);
        uint64 last = f.lastReport[msg.sender][accused];
        uint64 now_ = _timestamp();
        if (last != 0 && block.timestamp < uint256(last) + REPORT_COOLDOWN)
            revert ReportCooldown(id, last + uint64(REPORT_COOLDOWN));
        f.lastReport[msg.sender][accused] = now_;
        Rule storage r = _activeRule(f, id, ruleId);
        cid = ++f.caseCount;
        Case storage c = f.cases[cid];
        CaseView storage d = c.data;
        d.accused = accused;
        d.reporter = msg.sender;
        d.ruleId = ruleId;
        d.minFine = r.minFine;
        d.maxFine = r.maxFine;
        d.allowWaive = f.allowWaive;
        c.accusedEpoch = f.memberEpoch[accused];
        _startBallot(f, d.ballot, c.ballot, accused, CASE_VOTE_WINDOW, false);
        Member storage m = f.member[accused];
        ++m.openCases;
        if (block.timestamp >= m.exitFreeFrom) {
            if (m.openUntil < d.ballot.deadline) m.openUntil = d.ballot.deadline;
            m.exitFreeFrom = d.ballot.deadline + uint64(EXIT_WINDOW);
        }
        int8 decision = _castVote(f, d.ballot, c.ballot, id, cid, true);
        emit CaseReported(id, cid, accused, msg.sender, ruleId, note);
        emit CaseVoted(id, cid, msg.sender, true);
        if (decision > 0) _confirm(id, cid, c);
    }

    /// @notice Bỏ phiếu trong 48 giờ, kết thúc sớm khi đa số thuận hoặc đã không thể đủ đa số.
    function voteCase(uint256 id, uint256 cid, bool support) external {
        Fund storage f = _memberFund(id);
        Case storage c = _case(f, id, cid);
        _checkStatus(id, uint8(c.data.status), uint8(CaseStatus.Voting));
        int8 decision = _castVote(f, c.data.ballot, c.ballot, id, cid, support);
        emit CaseVoted(id, cid, msg.sender, support);
        if (decision > 0) _confirm(id, cid, c);
        else if (decision < 0) _rejectCase(f, id, cid, c);
    }

    /// @notice Bị cáo nhận lỗi trước hạn bỏ phiếu, xác nhận vụ ngay.
    function confess(uint256 id, uint256 cid) external {
        Fund storage f = _memberFund(id);
        Case storage c = _case(f, id, cid);
        _checkStatus(id, uint8(c.data.status), uint8(CaseStatus.Voting));
        _deadline(id, cid, c.data.ballot.deadline);
        if (msg.sender != c.data.accused || f.memberEpoch[msg.sender] != c.accusedEpoch)
            revert NotAccused();
        _confirm(id, cid, c);
    }

    /// @notice Mọi người đóng vụ Voting hết hạn hoặc đề xuất luật/chi hết hạn hay lỗi thời ở quỹ mở.
    /// @dev Giữ nguyên kiểm tra trạng thái; chỉ luật/chi được bỏ hạn khi membershipEpoch đã đổi.
    function closeExpired(uint256 id, VoteKind kind, uint256 itemId) external {
        Fund storage f = _openFund(id);
        uint64 deadline;
        bool stale = false;
        if (kind == VoteKind.Case) {
            Case storage c = _case(f, id, itemId);
            _checkStatus(id, uint8(c.data.status), uint8(CaseStatus.Voting));
            deadline = c.data.ballot.deadline;
            c.data.status = CaseStatus.Rejected;
            if (_sameAccused(f, c)) --f.member[c.data.accused].openCases;
        } else if (kind == VoteKind.Rule) {
            RuleProposal storage p = _ruleProposal(f, id, itemId);
            _checkStatus(id, uint8(p.data.status), uint8(ProposalStatus.Pending));
            deadline = p.data.ballot.deadline;
            stale = p.membershipEpoch != f.membershipEpoch;
            p.data.status = ProposalStatus.Rejected;
        } else {
            Spend storage p = _spend(f, id, itemId);
            _checkStatus(id, uint8(p.data.status), uint8(SpendStatus.Pending));
            deadline = p.data.ballot.deadline;
            stale = p.membershipEpoch != f.membershipEpoch;
            p.data.status = SpendStatus.Rejected;
        }
        if (!stale) _expired(deadline);
        emit Rejected(id, kind, itemId);
    }

    /// @notice Bị cáo commit cả khi quỹ đóng; sau 72 giờ thành viên bất kỳ được commit thay, chỉ một lần.
    function commitSpin(uint256 id, uint256 cid) external {
        Fund storage f = _fund(id);
        _requireMember(f, id, msg.sender);
        Case storage c = _case(f, id, cid);
        _checkStatus(id, uint8(c.data.status), uint8(CaseStatus.Confirmed));
        if (msg.sender != c.data.accused || f.memberEpoch[msg.sender] != c.accusedEpoch) {
            uint256 ready = uint256(c.data.confirmedAt) + SPIN_GRACE;
            if (block.timestamp < ready) revert TooEarly(ready);
        }
        c.data.commitBlock = block.number;
        c.data.status = CaseStatus.Spinning;
        emit SpinCommitted(id, cid, msg.sender, block.number);
    }

    /// @notice Mọi người chốt cả khi quỹ đóng từ khối commit + 2 để thu phạt trước khi bị cáo rời.
    /// @dev Hash quá hạn dùng khối trước, yếu hơn và có thể bị canh giờ.
    function finalizeSpin(uint256 id, uint256 cid) external {
        Fund storage f = _fund(id);
        Case storage c = _case(f, id, cid);
        _checkStatus(id, uint8(c.data.status), uint8(CaseStatus.Spinning));
        uint256 target = c.data.commitBlock + 1;
        if (block.number < target + 1) revert TooEarly(target + 1);
        bool fallbackUsed = block.number - target > 256;
        bytes32 h = fallbackUsed ? blockhash(block.number - 1) : blockhash(target);
        c.data.outcome = uint8(uint256(keccak256(abi.encode(h, id, cid, c.data.accused))) % (SLOTS + (c.data.allowWaive ? 1 : 0)));
        c.data.fine = _slot(c.data, c.data.outcome);
        c.data.status = CaseStatus.Fined;
        if (_sameAccused(f, c)) {
            --f.member[c.data.accused].openCases;
            --f.member[c.data.accused].confirmedCases;
            _applyFine(f, id, cid, c);
        } else {
            // Không thu tiền hay tạo nợ cho lần tham gia mới sau khi bị kick.
            c.data.fine = 0;
            emit FineApplied(id, cid, c.data.accused, 0, 0);
        }
        emit SpinFinalized(id, cid, c.data.outcome, c.data.fine, fallbackUsed);
    }

    /// @notice Thành viên không nợ đề xuất chi, không tự bỏ phiếu; chỉ chụp thành viên không nợ làm cử tri.
    function proposeSpend(uint256 id, uint128 amount, address recipient, string calldata reason)
        external returns (uint256 sid)
    {
        Fund storage f = _memberFund(id);
        _noDebt(f.member[msg.sender], id, msg.sender);
        _recipient(recipient);
        _text(reason);
        _spendBalance(f, id, amount);
        sid = ++f.spendCount;
        Spend storage p = f.spends[sid];
        p.data.proposer = msg.sender;
        p.data.recipient = recipient;
        p.data.amount = amount;
        p.membershipEpoch = f.membershipEpoch;
        _startBallot(f, p.data.ballot, p.ballot, address(0), PROPOSAL_WINDOW, true);
        if (p.data.ballot.eligible == 0) revert InvalidMemberCount(0);
        emit SpendProposed(id, sid, msg.sender, recipient, amount, reason);
    }

    /// @notice Cử tri ban đầu không nợ bỏ phiếu; bác sớm nếu không thể đạt đa số.
    function voteSpend(uint256 id, uint256 sid, bool support) external {
        Fund storage f = _memberFund(id);
        _noDebt(f.member[msg.sender], id, msg.sender);
        Spend storage p = _spend(f, id, sid);
        _checkStatus(id, uint8(p.data.status), uint8(SpendStatus.Pending));
        _fresh(f, p.membershipEpoch, id, sid);
        int8 decision = _castVote(f, p.data.ballot, p.ballot, id, sid, support);
        emit SpendVoted(id, sid, msg.sender, support);
        if (decision < 0) _rejectSpend(id, sid, p);
    }

    /// @notice Thành viên thực thi khoản chi đủ phiếu trước hạn; pool trước, tiền gửi sau, chuyển token cuối.
    function executeSpend(uint256 id, uint256 sid) external nonReentrant {
        Fund storage f = _memberFund(id);
        Spend storage p = _spend(f, id, sid);
        _checkStatus(id, uint8(p.data.status), uint8(SpendStatus.Pending));
        _fresh(f, p.membershipEpoch, id, sid);
        BallotView storage b = p.data.ballot;
        _deadline(id, sid, b.deadline);
        if (b.yes < b.needed) revert InsufficientVotes(id, sid);
        _spendBalance(f, id, p.data.amount);
        p.data.status = SpendStatus.Executed;
        _deductSpend(f, p.data.amount);
        emit SpendExecuted(id, sid, msg.sender);
        _pay(p.data.recipient, p.data.amount);
    }

    /// @notice Người đề xuất còn là thành viên hủy khoản chi đang chờ, kể cả hết hạn.
    function cancelSpend(uint256 id, uint256 sid) external {
        Fund storage f = _memberFund(id);
        Spend storage p = _spend(f, id, sid);
        _checkStatus(id, uint8(p.data.status), uint8(SpendStatus.Pending));
        if (p.data.proposer != msg.sender) revert NotProposer(id, sid);
        p.data.status = SpendStatus.Cancelled;
        emit SpendCancelled(id, sid, msg.sender);
    }

    /// @notice Đọc thông tin, số lượng và tối đa mười thành viên; văn bản đọc từ events.
    function getFund(uint256 id) external view returns (FundView memory v) {
        Fund storage f = _fund(id);
        v.goalAmount = f.goalAmount;
        v.admin = f.admin; v.status = f.status;
        v.maxMembers = f.maxMembers; v.allowWaive = f.allowWaive;
        v.minDeposit = f.minDeposit; v.fineCap = f.fineCap; v.inviteHash = f.inviteHash;
        v.pool = f.pool; v.totalDeposits = f.totalDeposits;
        v.rulesVersion = f.rulesVersion; v.rulesHash = f.rulesHash;
        v.memberCount = f.members.length; v.ruleCount = f.rules.length;
        v.ruleProposalCount = f.ruleProposalCount; v.caseCount = f.caseCount; v.spendCount = f.spendCount;
        v.membershipEpoch = f.membershipEpoch; v.activeRules = f.activeRules;
        v.members = f.members;
    }

    /// @notice Đọc số liệu thành viên, giữ thống kê và nợ kể cả sau rời nhóm.
    function getMember(uint256 id, address account) external view returns (Member memory) { return _fund(id).member[account]; }
    /// @notice Đọc luật theo chỉ số từ không; luật xóa vẫn giữ lịch sử.
    function getRule(uint256 id, uint256 ruleId) external view returns (Rule memory) {
        Fund storage f = _fund(id);
        if (ruleId >= f.rules.length) revert NotFound(id);
        return f.rules[ruleId];
    }
    /// @notice Đọc một vụ theo id bắt đầu từ một.
    /// @dev Frontend derives slots i=0..7 from this case's snapshot (not the current rule):
    /// minFine + floor((uint256(maxFine) - minFine) * i / 7).
    /// Append slot 8 = 0 only when allowWaive is true; use integer arithmetic.
    function getCase(uint256 id, uint256 cid) external view returns (CaseView memory) { return _case(_fund(id), id, cid).data; }
    /// @notice Đọc một đề xuất luật.
    function getRuleProposal(uint256 id, uint256 pid) external view returns (RuleProposalView memory) {
        return _ruleProposal(_fund(id), id, pid).data;
    }
    /// @notice Đọc một khoản chi.
    function getSpend(uint256 id, uint256 sid) external view returns (SpendView memory) { return _spend(_fund(id), id, sid).data; }
    /// @notice Đọc trang quỹ hiện tại của địa chỉ; chỉ mục xóa swap-and-pop nên không đảm bảo thứ tự.
    function fundsOfPage(address account, uint256 offset, uint256 limit) external view returns (uint256[] memory result) {
        uint256[] storage ids = _layout().fundsOf[account];
        uint256 n = _page(ids.length, offset, limit);
        result = new uint256[](n);
        for (uint256 i; i < n; ++i) result[i] = ids[offset + i];
    }
    /// @notice Đọc số quỹ đã tạo.
    function fundCount() external view returns (uint256) { return _layout().fundCount; }
    /// @notice Đọc token cố định khi khởi tạo.
    function usdc() external view returns (address) { return address(_layout().usdc); }

    /// @notice Owner lên lịch logic có mã; thay lịch bắt đầu lại hai ngày.
    function scheduleUpgrade(address implementation) external onlyOwner {
        if (implementation == address(0)) revert ZeroAddress();
        if (implementation.code.length == 0) revert InvalidImplementation();
        Layout storage s = _layout();
        s.pendingImplementation = implementation;
        s.upgradeReadyAt = _timestamp() + uint64(UPGRADE_DELAY);
        emit UpgradeScheduled(implementation, s.upgradeReadyAt);
    }
    /// @notice Owner hủy lịch nâng cấp.
    function cancelUpgrade() external onlyOwner {
        Layout storage s = _layout();
        address implementation = s.pendingImplementation;
        if (implementation == address(0)) revert UpgradeNotScheduled();
        delete s.pendingImplementation; delete s.upgradeReadyAt;
        emit UpgradeCancelled(implementation);
    }
    /// @notice Đọc lịch nâng cấp.
    function pendingUpgrade() external view returns (address implementation, uint64 readyAt) {
        Layout storage s = _layout(); return (s.pendingImplementation, s.upgradeReadyAt);
    }
    /// @notice Cấm từ bỏ owner; bàn giao chỉ bằng hai bước kế thừa.
    function renounceOwnership() public pure override { revert RenounceDisabled(); }

    function _authorizeUpgrade(address implementation) internal override onlyOwner {
        Layout storage s = _layout();
        if (s.pendingImplementation == address(0)) revert UpgradeNotScheduled();
        if (implementation != s.pendingImplementation) revert UpgradeMismatch(s.pendingImplementation);
        if (block.timestamp < s.upgradeReadyAt) revert UpgradeNotReady(s.upgradeReadyAt);
        delete s.pendingImplementation; delete s.upgradeReadyAt;
    }
    function _layout() private pure returns (Layout storage s) {
        bytes32 location = STORAGE_LOCATION;
        assembly ("memory-safe") { s.slot := location }
    }
    function _fund(uint256 id) private view returns (Fund storage f) {
        _checkItem(id, id, _layout().fundCount);
        return _layout().funds[id];
    }
    function _openFund(uint256 id) private view returns (Fund storage f) {
        f = _fund(id);
        _checkStatus(id, uint8(f.status), uint8(FundStatus.Open));
    }
    function _memberFund(uint256 id) private view returns (Fund storage f) {
        f = _openFund(id); _requireMember(f, id, msg.sender);
    }
    function _adminFund(uint256 id) private view returns (Fund storage f) {
        f = _openFund(id);
        if (f.admin != msg.sender) revert NotAdmin(id);
    }
    function _requireMember(Fund storage f, uint256 id, address account) private view {
        if (!f.member[account].joined) revert NotMember(id, account);
    }
    function _room(Fund storage f) private view {
        if (f.members.length >= f.maxMembers) revert InvalidMemberCount(f.members.length);
    }
    function _initFund(Fund storage f, CreateParams calldata p) private {
        f.goalAmount = p.goalAmount;
        f.admin = msg.sender; f.maxMembers = p.maxMembers; f.allowWaive = p.allowWaive;
        f.minDeposit = p.minDeposit; f.fineCap = p.fineCap; f.inviteHash = p.inviteHash;
    }
    function _join(Fund storage f, uint256 id, bytes32 hash, uint256 amount) private {
        if (hash != f.rulesHash) revert RulesChanged(id);
        if (f.member[msg.sender].joined) revert AlreadyMember(id, msg.sender);
        uint64 retryAt = f.rejoinAfter[msg.sender];
        if (block.timestamp < retryAt) revert RejoinCooldown(id, retryAt);
        _room(f);
        Member storage m = f.member[msg.sender];
        m.joined = true; m.joinedAt = _timestamp();
        ++f.memberEpoch[msg.sender];
        ++f.membershipEpoch;
        delete f.invited[msg.sender];
        f.members.push(msg.sender);
        f.memberIndexPlusOne[msg.sender] = f.members.length;
        Layout storage s = _layout();
        s.fundsOf[msg.sender].push(id);
        s.fundIndexPlusOne[msg.sender][id] = s.fundsOf[msg.sender].length;
        uint128 received = amount == 0 ? 0 : _pull(amount);
        if (received < f.minDeposit) revert MinimumDeposit(received, f.minDeposit);
        _credit(f, id, msg.sender, received);
        emit MemberJoined(id, msg.sender, hash, received);
    }
    // Chỉ tương tác lấy tiền trước khi ghi lượng thực nhận; toàn bộ hàm ngoài đã khóa tái nhập.
    function _pull(uint256 amount) private returns (uint128) {
        if (amount == 0) revert InvalidAmount(amount);
        IERC20 token = _layout().usdc;
        uint256 beforeBalance = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = token.balanceOf(address(this)) - beforeBalance;
        if (received < 1) revert InvalidAmount(received);
        return _u128(received);
    }
    function _credit(Fund storage f, uint256 id, address account, uint128 received) private {
        Member storage m = f.member[account];
        m.vestFrom = _timestamp();
        uint128 paid = received < m.debt ? received : m.debt;
        if (paid != 0) {
            m.debt -= paid;
            f.pool = _add(f.pool, paid);
            m.finesPaid = _add(m.finesPaid, paid);
            emit DebtRepaid(id, account, paid, m.debt);
        }
        uint128 rest = received - paid;
        m.deposit = _add(m.deposit, rest);
        f.totalDeposits = _add(f.totalDeposits, rest);
        m.contributed = _add(m.contributed, received);
        emit Deposited(id, account, received, m.deposit);
    }
    function _settleDebt(Fund storage f, uint256 id, address account) private {
        Member storage m = f.member[account];
        uint128 paid = m.deposit < m.debt ? m.deposit : m.debt;
        if (paid == 0) return;
        m.deposit -= paid; f.totalDeposits -= paid; m.debt -= paid;
        f.pool = _add(f.pool, paid); m.finesPaid = _add(m.finesPaid, paid);
        emit DebtRepaid(id, account, paid, m.debt);
    }
    /// @dev Chia pool trước khi xóa thành viên; vòng lặp tối đa mười người, không cố định phần chia lúc đóng.
    function _settleExit(Fund storage f, uint256 id, address account) internal returns (uint256 refund) {
        _settleDebt(f, id, account);
        Member storage m = f.member[account];
        uint256 vestedDeposits = 0;
        for (uint256 i; i < f.members.length; ++i) {
            Member storage other = f.member[f.members[i]];
            if (_vested(other)) vestedDeposits += other.deposit;
        }
        uint256 share = 0;
        if (vestedDeposits != 0) {
            if (_vested(m)) share = uint256(f.pool) * m.deposit / vestedDeposits;
        } else if (f.status == FundStatus.Closed) {
            share = f.pool / f.members.length;
        }
        refund = uint256(m.deposit) + share;
        f.pool -= uint128(share);
        f.totalDeposits -= m.deposit; m.deposit = 0;
        _removeMember(f, id, account);
        _pay(account, refund);
    }
    function _vested(Member storage m) private view returns (bool) {
        return block.timestamp >= uint256(m.vestFrom) + VEST_PERIOD;
    }
    function _removeMember(Fund storage f, uint256 id, address account) private {
        uint256 index = f.memberIndexPlusOne[account] - 1;
        address moved = f.members[f.members.length - 1];
        f.members[index] = moved;
        f.memberIndexPlusOne[moved] = index + 1;
        f.members.pop();
        delete f.memberIndexPlusOne[account];
        f.member[account].joined = false;
        f.member[account].openCases = 0;
        f.member[account].confirmedCases = 0;
        f.member[account].openUntil = 0;
        ++f.membershipEpoch;
        f.rejoinAfter[account] = _timestamp() + uint64(REJOIN_COOLDOWN);
        Layout storage s = _layout();
        uint256[] storage ids = s.fundsOf[account];
        uint256 userIndex = s.fundIndexPlusOne[account][id] - 1;
        uint256 movedId = ids[ids.length - 1];
        ids[userIndex] = movedId;
        s.fundIndexPlusOne[account][movedId] = userIndex + 1;
        ids.pop();
        delete s.fundIndexPlusOne[account][id];
    }
    function _validateRule(RuleInput calldata r, uint128 cap) private pure {
        _name(r.name); _text(r.description);
        if (r.minFine > r.maxFine || r.maxFine > cap || r.maxFine > MAX_FINE_CAP)
            revert InvalidFineRange();
    }
    function _ruleRoom(Fund storage f) private view {
        if (f.activeRules >= MAX_RULES) revert InvalidRuleCount(uint256(f.activeRules) + 1);
        if (f.rules.length >= MAX_RULE_SLOTS) revert InvalidRuleCount(f.rules.length + 1);
    }
    function _fresh(Fund storage f, uint32 epoch, uint256 id, uint256 itemId) private view {
        if (epoch != f.membershipEpoch) revert StaleProposal(id, itemId);
    }
    function _activeRule(Fund storage f, uint256 id, uint256 ruleId) private view returns (Rule storage r) {
        if (ruleId >= f.rules.length || !f.rules[ruleId].active) revert RuleNotActive(id, ruleId);
        return f.rules[ruleId];
    }
    // Hash công khai: keccak256(abi.encode(version, RuleTerms[] đang hoạt động, uint256[] ruleIds)).
    // RuleTerms theo thứ tự minFine, maxFine, keccak256(abi.encode(name, description)).
    function _rehash(Fund storage f) private {
        ++f.rulesVersion;
        uint256 n = f.activeRules;
        RuleTerms[] memory inputs = new RuleTerms[](n);
        uint256[] memory ids = new uint256[](n);
        uint256 cursor = 0;
        for (uint256 i; i < f.rules.length; ++i) {
            Rule storage r = f.rules[i];
            if (!r.active) continue;
            inputs[cursor] = RuleTerms(r.minFine, r.maxFine, r.textHash);
            ids[cursor++] = i;
        }
        f.rulesHash = keccak256(abi.encode(f.rulesVersion, inputs, ids));
    }
    /// @dev Ghi các quy định ban đầu (văn bản chỉ nằm trong event) và tính rulesHash đầu tiên.
    function _initRules(Fund storage f, uint256 id, RuleInput[] calldata rules) private {
        f.activeRules = uint8(rules.length);
        for (uint256 i; i < rules.length; ++i) {
            RuleInput calldata input = rules[i];
            _validateRule(input, f.fineCap);
            Rule storage r = f.rules.push();
            r.minFine = input.minFine;
            r.maxFine = input.maxFine;
            r.textHash = _textHash(input.name, input.description);
            r.active = true;
            emit RuleDefined(id, i, input.name, input.description);
        }
        _rehash(f);
    }
    /// @dev Áp dụng đề xuất luật; trả true nếu cần phát RuleDefined (Add/Edit đã áp dụng).
    function _applyRule(Fund storage f, uint256 id, uint256 pid, RuleProposal storage p) private returns (bool defined) {
        RuleProposalView storage d = p.data;
        if (d.kind != RuleKind.Add && !f.rules[d.ruleId].active) {
            _rejectRule(id, pid, p); return false;
        }
        if (d.kind == RuleKind.Add) {
            _ruleRoom(f);
            ++f.activeRules;
            d.ruleId = f.rules.length;
            Rule storage added = f.rules.push();
            _writeRule(added, d.rule);
        } else if (d.kind == RuleKind.Remove) {
            --f.activeRules;
            f.rules[d.ruleId].active = false;
        } else {
            _writeRule(f.rules[d.ruleId], d.rule);
        }
        d.status = ProposalStatus.Applied;
        _rehash(f);
        emit RuleApplied(id, pid, f.rulesHash, f.rulesVersion);
        return d.kind != RuleKind.Remove;
    }
    function _writeRule(Rule storage r, RuleTerms storage input) private {
        r.textHash = input.textHash;
        r.minFine = input.minFine; r.maxFine = input.maxFine; r.active = true;
    }
    function _emitRuleDefined(uint256 id, uint256 ruleId, string calldata name, string calldata description) private {
        emit RuleDefined(id, ruleId, name, description);
    }
    function _textHash(string calldata name, string calldata description) private pure returns (bytes32) {
        return keccak256(abi.encode(name, description));
    }
    function _rejectRule(uint256 id, uint256 pid, RuleProposal storage p) private {
        p.data.status = ProposalStatus.Rejected;
        emit Rejected(id, VoteKind.Rule, pid);
    }
    function _rejectSpend(uint256 id, uint256 sid, Spend storage p) private {
        p.data.status = SpendStatus.Rejected;
        emit Rejected(id, VoteKind.Spend, sid);
    }
    function _startBallot(Fund storage f, BallotView storage d, Ballot storage b, address excluded, uint256 window, bool debtFree) private {
        d.deadline = _timestamp() + uint64(window);
        uint8 eligible = 0;
        for (uint256 i; i < f.members.length; ++i) {
            address account = f.members[i];
            if (account == excluded || (debtFree && f.member[account].debt != 0)) continue;
            b.voterEpoch[account] = f.memberEpoch[account];
            ++eligible;
        }
        d.eligible = eligible;
        d.needed = eligible / 2 + 1;
    }
    function _eligible(Fund storage f, Ballot storage b, address account) private view returns (bool) {
        return f.member[account].joined && b.voterEpoch[account] != 0 && b.voterEpoch[account] == f.memberEpoch[account];
    }
    // Bộ máy phiếu dùng chung: 1 = đủ đa số, -1 = không thể đạt đa số, 0 = tiếp tục.
    function _castVote(Fund storage f, BallotView storage d, Ballot storage b, uint256 id, uint256 itemId, bool support)
        private returns (int8)
    {
        _deadline(id, itemId, d.deadline);
        if (!_eligible(f, b, msg.sender)) revert NotEligible(id, itemId);
        if (b.voted[msg.sender]) revert AlreadyVoted(id, itemId);
        b.voted[msg.sender] = true;
        if (support) ++d.yes; else ++d.no;
        if (d.yes >= d.needed) return 1;
        if (d.no > d.eligible - d.needed) return -1;
        return 0;
    }
    function _sameAccused(Fund storage f, Case storage c) private view returns (bool) {
        return f.member[c.data.accused].joined && f.memberEpoch[c.data.accused] == c.accusedEpoch;
    }
    function _confirm(uint256 id, uint256 cid, Case storage c) private {
        Fund storage f = _layout().funds[id];
        if (_sameAccused(f, c)) ++f.member[c.data.accused].confirmedCases;
        c.data.status = CaseStatus.Confirmed; c.data.confirmedAt = _timestamp();
        emit CaseConfirmed(id, cid, msg.sender);
    }
    function _rejectCase(Fund storage f, uint256 id, uint256 cid, Case storage c) private {
        c.data.status = CaseStatus.Rejected;
        if (_sameAccused(f, c)) --f.member[c.data.accused].openCases;
        emit Rejected(id, VoteKind.Case, cid);
    }
    function _slot(CaseView storage c, uint8 outcome) private view returns (uint128) {
        if (outcome == SLOTS) return 0;
        return uint128(uint256(c.minFine) + uint256(c.maxFine - c.minFine) * outcome / (SLOTS - 1));
    }
    function _applyFine(Fund storage f, uint256 id, uint256 cid, Case storage c) private {
        Member storage m = f.member[c.data.accused];
        uint128 fine = c.data.fine;
        uint128 paid = fine < m.deposit ? fine : m.deposit;
        m.deposit -= paid; f.totalDeposits -= paid; f.pool = _add(f.pool, paid);
        uint128 addedDebt = fine - paid;
        m.debt = _add(m.debt, addedDebt); m.finesPaid = _add(m.finesPaid, paid); ++m.fineCount;
        Rule storage r = f.rules[c.data.ruleId];
        r.totalFined = _add(r.totalFined, fine); ++r.timesFined;
        emit FineApplied(id, cid, c.data.accused, paid, addedDebt);
    }
    // Trừ theo tổng cố định, chia dư từng đơn vị cho các thành viên có tiền còn lại theo thứ tự mảng.
    function _deductSpend(Fund storage f, uint128 amount) private {
        uint128 fromPool = amount < f.pool ? amount : f.pool;
        f.pool -= fromPool;
        uint256 rest = amount - fromPool;
        if (rest == 0) return;
        uint256 total = f.totalDeposits;
        uint256 deducted = 0;
        uint256[] memory cuts = new uint256[](f.members.length);
        for (uint256 i; i < f.members.length; ++i) {
            cuts[i] = rest * f.member[f.members[i]].deposit / total;
            deducted += cuts[i];
        }
        uint256 dust = rest - deducted;
        for (uint256 i; i < f.members.length; ++i) {
            Member storage m = f.member[f.members[i]];
            if (dust != 0 && m.deposit > cuts[i]) { ++cuts[i]; --dust; }
            m.deposit -= uint128(cuts[i]);
        }
        f.totalDeposits -= uint128(rest);
    }
    function _case(Fund storage f, uint256 id, uint256 cid) private view returns (Case storage) {
        _checkItem(id, cid, f.caseCount);
        return f.cases[cid];
    }
    function _ruleProposal(Fund storage f, uint256 id, uint256 pid) private view returns (RuleProposal storage) {
        _checkItem(id, pid, f.ruleProposalCount);
        return f.ruleProposals[pid];
    }
    function _spend(Fund storage f, uint256 id, uint256 sid) private view returns (Spend storage) {
        _checkItem(id, sid, f.spendCount);
        return f.spends[sid];
    }
    /// @dev Dùng chung kiểm tra id bắt đầu từ một, giữ nguyên lỗi và thứ tự kiểm tra.
    function _checkItem(uint256 id, uint256 itemId, uint256 count) private pure {
        if (itemId == 0 || itemId > count) revert NotFound(id);
    }
    /// @dev Dùng chung lỗi trạng thái cho quỹ, vụ và đề xuất; không bỏ kiểm tra quyền gọi.
    function _checkStatus(uint256 id, uint8 actual, uint8 wanted) private pure {
        if (actual != wanted) revert WrongStatus(id, actual);
    }
    /// @dev confirmedCases đếm cả Confirmed và Spinning; không được quyết toán trước khi chốt.
    function _noConfirmed(Member storage m, uint256 id) private view {
        if (m.confirmedCases != 0) revert OpenCases(id, m.confirmedCases);
    }
    function _spendBalance(Fund storage f, uint256 id, uint128 amount) private view {
        if (amount == 0) revert InvalidAmount(amount);
        uint256 available = uint256(f.pool) + f.totalDeposits;
        if (amount > available) revert InsufficientBalance(id, available);
    }
    function _noDebt(Member storage m, uint256 id, address account) private view {
        if (m.debt != 0) revert DebtOutstanding(id, m.debt);
    }
    function _recipient(address account) private view {
        if (account == address(0) || account == address(this)) revert InvalidRecipient(account);
    }
    function _pay(address account, uint256 amount) private {
        if (amount != 0) _layout().usdc.safeTransfer(account, amount);
    }
    function _name(string calldata value) private pure {
        uint256 n = bytes(value).length;
        if (n == 0 || n > 40) revert InvalidName(n);
    }
    function _boundedName(string calldata value) private pure {
        if (bytes(value).length > 40) revert InvalidName(bytes(value).length);
    }
    function _text(string calldata value) private pure {
        if (bytes(value).length > 140) revert TextTooLong(bytes(value).length);
    }
    function _u128(uint256 amount) private pure returns (uint128) {
        if (amount > type(uint128).max) revert InvalidAmount(amount);
        return uint128(amount);
    }
    function _add(uint128 a, uint128 b) private pure returns (uint128) { return _u128(uint256(a) + b); }
    function _timestamp() private view returns (uint64) {
        if (block.timestamp > type(uint64).max - PROPOSAL_WINDOW) revert TimestampOverflow();
        return uint64(block.timestamp);
    }
    function _deadline(uint256 id, uint256 itemId, uint64 deadline) private view {
        if (block.timestamp >= deadline) revert VoteExpired(id, deadline);
    }
    function _expired(uint64 deadline) private view {
        if (block.timestamp < deadline) revert TooEarly(deadline);
    }
    function _page(uint256 total, uint256 offset, uint256 limit) private pure returns (uint256 n) {
        if (offset >= total) return 0;
        if (limit > MAX_PAGE) limit = MAX_PAGE;
        n = total - offset;
        if (n > limit) n = limit;
    }
}
