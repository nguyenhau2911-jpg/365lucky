// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import {Ownable2StepUpgradeable} from "@openzeppelin/contracts-upgradeable/access/Ownable2StepUpgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts/proxy/utils/UUPSUpgradeable.sol";
// OZ 5.6.1 dùng chung bộ bảo vệ có namespace cho cả proxy; không còn bản Upgradeable riêng.
import {ReentrancyGuard as ReentrancyGuardUpgradeable} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title SharedSavings
 * @notice Nhiều ví chung USDC trên Arc Testnet (5042002), mỗi ví có từ hai đến năm thành viên.
 * @custom:upgrade-strategy UUPS proxy; _authorizeUpgrade is onlyOwner AND requires a scheduled implementation after UPGRADE_DELAY; storage is a single EIP-7201 namespaced struct, append-only
 * @dev Nâng cấp chỉ do owner thực hiện sau lịch chờ hai ngày; giữ tương thích lưu trữ bằng cách chỉ
 * nối thêm trường vào struct namespace EIP-7201, không đổi thứ tự hoặc kiểu các trường đã có.
 * @dev Giả định bảo mật
 * - Người dùng chủ động chọn hợp đồng nâng cấp được: owner vẫn có thể thay logic và lấy toàn bộ
 *   USDC của mọi ví sau thời gian chờ hai ngày. Khuyến nghị owner là multisig; không có cơ chế tạm dừng.
 *   Sự kiện UpgradeScheduled báo trước hai ngày để thành viên đề xuất và thực thi rút tiền nếu đủ phiếu.
 *   Thời gian chờ hai ngày không bảo vệ được thành viên nếu họ không thể đạt ngưỡng đủ nhanh.
 * - Người tạo có thể thêm người khác làm thành viên mà không cần đồng ý; việc này không lấy hay khóa
 *   tiền của người bị thêm (họ chưa có tiền trong ví), không chặn họ tham gia ví khác, chỉ làm rối danh
 *   sách ví và biến họ thành người ký của ví đó. Frontend ẩn ví người dùng chưa đóng góp, trừ khi họ mở ví.
 * - Các thành viên đạt ngưỡng kiểm soát toàn bộ ví, kể cả rút hết tiền và thay đổi thành viên.
 *   Phải tin cậy các thành viên; nếu mất hơn n - threshold khóa thì ví có thể bị khóa vĩnh viễn.
 * - USDC là ERC-20 chuẩn, sáu chữ số thập phân, không thu phí chuyển và không rebase.
 *   Nhà phát hành có thể chặn địa chỉ hoặc chuyển tiền; giao dịch thất bại hoàn tác toàn bộ trạng thái.
 * - USDC chuyển trực tiếp đến proxy không thuộc ví nào và không thể thu hồi bằng logic hiện tại.
 *   Không có rescue, sweep, phí, lợi suất hay đường rút tiền khác ngoài đề xuất được thực thi.
 * - block.timestamp quyết định thời hạn đề xuất bảy ngày và thời gian chờ nâng cấp hai ngày;
 *   thời điểm tạo chỉ là dữ liệu hiển thị, không dùng để sinh ngẫu nhiên.
 *   Sai lệch vài giây của đồng hồ chuỗi được chấp nhận.
 * - Frontend và RPC không được tin cậy để cấp quyền. Thành viên gửi giao dịch trực tiếp,
 *   không có chữ ký ngoài chuỗi; giao diện nên cấp allowance đúng số tiền nạp, không cấp vô hạn.
 * - Một lỗi logic có thể ảnh hưởng mọi ví. Nâng cấp phải giữ nguyên thứ tự và kiểu trường đã có;
 *   chỉ nối thêm trường hoặc namespace mới và kiểm tra tương thích bố cục trước mỗi nâng cấp.
 * - Mục tiêu chỉ để thông tin, không tự khóa hoặc giải ngân. Không hỗ trợ token khác hay tiền native.
 * - Các hàm kế thừa owner(), pendingOwner() cho mọi người đọc, không đổi trạng thái;
 *   transferOwnership(address) chỉ owner khởi tạo/hủy bàn giao, acceptOwnership() chỉ người được
 *   chỉ định nhận quyền; renounceOwnership() luôn bị cấm, không được từ bỏ quyền về địa chỉ không.
 * - upgradeToAndCall(address,bytes) kế thừa chỉ owner gọi qua proxy với implementation đã lên lịch
 *   và hết thời gian chờ để thay logic và gọi dữ liệu;
 *   proxiableUUID() chỉ đọc trực tiếp implementation, không gọi qua proxy;
 *   UPGRADE_INTERFACE_VERSION() cho mọi người đọc phiên bản, không đổi trạng thái.
 */
contract SharedSavings is Initializable, Ownable2StepUpgradeable, UUPSUpgradeable, ReentrancyGuardUpgradeable {
    using SafeERC20 for IERC20;

    enum Kind { Withdraw, AddMember, RemoveMember, SetThreshold }
    enum Status { Pending, Executed, Cancelled }
    enum ProposalState { Waiting, Ready, Executed, Cancelled, Expired }

    /// @custom:storage-location erc7201:lucky365.storage.SharedSavings
    struct Layout {
        IERC20 usdc;
        uint256 vaultCount;
        mapping(uint256 => Vault) vaults;
        mapping(address => uint256[]) vaultsOf;
        mapping(address => mapping(uint256 => uint256)) vaultIndexPlusOne;
        address pendingImplementation;
        uint64 readyAt;
    }

    struct Vault {
        string name;
        string goalName;
        uint128 goalAmount;
        uint128 balance;
        uint8 threshold;
        address[] members;
        mapping(address => uint128) contributed;
        uint256 proposalCount;
        mapping(uint256 => Proposal) proposals;
        // Trường nối thêm để phục vụ thời điểm tạo ví mà giao diện yêu cầu.
        uint64 createdAt;
    }

    struct Proposal {
        Kind kind;
        Status status;
        address proposer;
        address target;
        uint128 amount;
        uint64 createdAt;
        uint64 expiresAt;
        string reason;
        mapping(address => bool) approvedBy;
    }

    struct VaultView {
        string name;
        string goalName;
        uint128 goalAmount;
        uint128 balance;
        address[] members;
        uint8 threshold;
        uint128[] contributions;
        uint64 createdAt;
    }

    struct ProposalView {
        Kind kind;
        address proposer;
        address to;
        uint128 amount;
        address memberArg;
        uint8 newThreshold;
        string reason;
        uint64 createdAt;
        uint64 expiresAt;
        Status status;
        uint8 currentApprovals;
        ProposalState state;
    }

    error ZeroAddress();
    /// @dev Người nhận rút tiền không hợp lệ (chính hợp đồng này).
    error InvalidRecipient(address recipient);
    error InvalidName(uint256 length);
    error InvalidGoalAmount(uint256 goalAmount);
    error InvalidMemberCount(uint256 count);
    error DuplicateMember(address member);
    error NotMember(uint256 vaultId, address account);
    error InvalidThreshold(uint256 supplied, uint256 memberCount);
    error VaultNotFound(uint256 vaultId);
    error ProposalNotFound(uint256 proposalId);
    error InvalidAmount(uint256 amount);
    error AmountOverflow(uint256 amount);
    error ReasonTooLong(uint256 length);
    error AlreadyMember(address member);
    error MemberNotFound(address member);
    error ProposalNotPending(uint256 vaultId, uint256 proposalId);
    error ProposalExpired(uint256 vaultId, uint256 proposalId);
    error AlreadyApproved(uint256 vaultId, uint256 proposalId, address member);
    error InsufficientApprovals(uint256 vaultId, uint256 proposalId, uint8 actual, uint8 required);
    error InsufficientBalance(uint256 vaultId, uint128 available, uint128 requested);
    error NotProposer(uint256 vaultId, uint256 proposalId, address caller);
    error TimestampOverflow(uint256 timestamp);
    error UpgradeNotScheduled();
    error UpgradeNotReady(uint64 readyAt);
    error UpgradeMismatch(address supplied, address scheduled);
    error InvalidImplementation(address implementation);
    error RenounceDisabled();

    event VaultCreated(uint256 indexed vaultId, address indexed creator, string name, uint128 goalAmount, uint8 threshold);
    event Deposited(uint256 indexed vaultId, address indexed member, uint256 amount, uint128 newBalance);
    event ProposalCreated(
        uint256 indexed vaultId, uint256 indexed proposalId, address indexed proposer,
        Kind kind, address target, uint128 amount, string reason, uint64 expiresAt
    );
    event ProposalApproved(uint256 indexed vaultId, uint256 indexed proposalId, address indexed member, uint8 approvals);
    event ProposalExecuted(uint256 indexed vaultId, uint256 indexed proposalId, address indexed executor);
    event ProposalCancelled(uint256 indexed vaultId, uint256 indexed proposalId, address indexed proposer);
    event MemberAdded(uint256 indexed vaultId, address indexed member);
    event MemberRemoved(uint256 indexed vaultId, address indexed member);
    event ThresholdChanged(uint256 indexed vaultId, uint8 oldThreshold, uint8 newThreshold);
    event UpgradeScheduled(address indexed newImplementation, uint64 readyAt);
    event UpgradeCancelled(address indexed newImplementation);

    // Công thức kiểm thử EIP-7201:
    // keccak256(abi.encode(uint256(keccak256("lucky365.storage.SharedSavings")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 private constant STORAGE_LOCATION =
        0xb00f39afa5613ec4e797966c6c1d754f5476eb74e8dc029e2c411dccd3f5c100;
    uint256 private constant MAX_MEMBERS = 5;
    uint256 private constant MAX_PAGE = 50;
    uint256 private constant PROPOSAL_LIFETIME = 7 days;
    uint256 public constant UPGRADE_DELAY = 2 days;

    /// @notice Khi triển khai implementation, khóa mọi lần khởi tạo trực tiếp; không tạo ví hay chuyển tiền.
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /// @notice Bất kỳ người nào khởi tạo proxy một lần, đặt token USDC và owner; phải gọi nguyên tử khi tạo proxy.
    /// @dev Bộ bảo vệ OZ 5.6.1 có namespace hoạt động khi ô proxy ban đầu bằng không, không cần hàm init riêng.
    function initialize(address usdc_, address owner_) external initializer {
        if (usdc_ == address(0) || owner_ == address(0)) revert ZeroAddress();
        __Ownable_init(owner_);
        __Ownable2Step_init();
        _layout().usdc = IERC20(usdc_);
    }

    /// @notice Người gọi thuộc danh sách tạo một ví mới, đăng ký chỉ mục cho mọi thành viên; không chuyển tiền.
    function createVault(
        string calldata name, string calldata goalName, uint128 goalAmount,
        address[] calldata members, uint8 threshold
    ) external returns (uint256 vaultId) {
        _validateName(name);
        _validateName(goalName);
        if (goalAmount == 0) revert InvalidGoalAmount(goalAmount);
        _validateInitialMembers(members, threshold);
        Layout storage s = _layout();
        vaultId = ++s.vaultCount;
        Vault storage v = s.vaults[vaultId];
        v.name = name;
        v.goalName = goalName;
        v.goalAmount = goalAmount;
        v.threshold = threshold;
        v.createdAt = _timestamp();
        emit VaultCreated(vaultId, msg.sender, name, goalAmount, threshold);
        for (uint256 i; i < members.length; ++i) {
            _addMember(s, v, vaultId, members[i]);
        }
    }

    /// @notice Chỉ thành viên nạp USDC, tăng số dư ví và đóng góp trọn đời theo lượng thực nhận; chống tái nhập.
    function deposit(uint256 vaultId, uint256 amount) external nonReentrant {
        Vault storage v = _memberVault(vaultId);
        if (amount == 0) revert InvalidAmount(amount);
        IERC20 token = _layout().usdc;
        uint256 beforeBalance = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = token.balanceOf(address(this)) - beforeBalance;
        // Số nhận được là chênh lệch số dư thực, nên không thể là 0 hoặc âm khi giao dịch thành công.
        if (received < 1) revert InvalidAmount(received);
        if (received > type(uint128).max) revert AmountOverflow(received);
        uint256 balance = uint256(v.balance) + received;
        uint256 contribution = uint256(v.contributed[msg.sender]) + received;
        if (balance > type(uint128).max || contribution > type(uint128).max) revert AmountOverflow(balance > type(uint128).max ? balance : contribution);
        v.balance = uint128(balance);
        v.contributed[msg.sender] = uint128(contribution);
        emit Deposited(vaultId, msg.sender, received, v.balance);
    }

    /// @notice Chỉ thành viên tạo đề xuất bảy ngày và tự chấp thuận; amount chứa ngưỡng mới cho SetThreshold.
    /// @dev target là người nhận hoặc thành viên tùy loại; tham số không dùng vẫn được lưu nhưng không có tác dụng.
    function propose(uint256 vaultId, Kind kind, address target, uint128 amount, string calldata reason)
        external returns (uint256 proposalId)
    {
        Vault storage v = _memberVault(vaultId);
        if (bytes(reason).length > 140) revert ReasonTooLong(bytes(reason).length);
        _validateAction(v, kind, target, amount);
        proposalId = ++v.proposalCount;
        Proposal storage p = v.proposals[proposalId];
        p.kind = kind;
        p.status = Status.Pending;
        p.proposer = msg.sender;
        p.target = target;
        p.amount = amount;
        p.createdAt = _timestamp();
        p.expiresAt = p.createdAt + uint64(PROPOSAL_LIFETIME);
        p.reason = reason;
        p.approvedBy[msg.sender] = true;
        _emitProposalCreated(vaultId, proposalId, p);
        emit ProposalApproved(vaultId, proposalId, msg.sender, 1);
    }

    /// @notice Chỉ thành viên chấp thuận một lần cho đề xuất đang chờ và chưa hết hạn; không tự thực thi.
    function approve(uint256 vaultId, uint256 proposalId) external {
        Vault storage v = _memberVault(vaultId);
        Proposal storage p = _proposal(v, proposalId);
        _requireActive(p, vaultId, proposalId);
        if (p.approvedBy[msg.sender]) revert AlreadyApproved(vaultId, proposalId, msg.sender);
        p.approvedBy[msg.sender] = true;
        emit ProposalApproved(vaultId, proposalId, msg.sender, _currentApprovals(v, p));
    }

    /// @notice Chỉ thành viên thực thi đề xuất đủ phiếu hiện tại; ghi trạng thái và số dư trước khi chuyển USDC.
    function execute(uint256 vaultId, uint256 proposalId) external nonReentrant {
        Vault storage v = _memberVault(vaultId);
        Proposal storage p = _proposal(v, proposalId);
        _requireActive(p, vaultId, proposalId);
        uint8 approvals = _currentApprovals(v, p);
        if (approvals < v.threshold) revert InsufficientApprovals(vaultId, proposalId, approvals, v.threshold);
        _validateAction(v, p.kind, p.target, p.amount);
        p.status = Status.Executed;
        if (p.kind == Kind.Withdraw) {
            if (p.amount > v.balance) revert InsufficientBalance(vaultId, v.balance, p.amount);
            v.balance -= p.amount;
        } else if (p.kind == Kind.AddMember) {
            _addMember(_layout(), v, vaultId, p.target);
        } else if (p.kind == Kind.RemoveMember) {
            _removeMember(v, vaultId, p.target);
        } else {
            uint8 previous = v.threshold;
            v.threshold = uint8(p.amount);
            emit ThresholdChanged(vaultId, previous, v.threshold);
        }
        emit ProposalExecuted(vaultId, proposalId, msg.sender);
        if (p.kind == Kind.Withdraw) {
            _layout().usdc.safeTransfer(p.target, p.amount);
        }
    }

    /// @notice Chỉ người đề xuất còn là thành viên được hủy đề xuất đang chờ, kể cả đã hết hạn; không chuyển tiền.
    function cancel(uint256 vaultId, uint256 proposalId) external {
        Vault storage v = _memberVault(vaultId);
        Proposal storage p = _proposal(v, proposalId);
        if (p.status != Status.Pending) revert ProposalNotPending(vaultId, proposalId);
        if (p.proposer != msg.sender) revert NotProposer(vaultId, proposalId, msg.sender);
        p.status = Status.Cancelled;
        emit ProposalCancelled(vaultId, proposalId, msg.sender);
    }

    /// @notice Mọi người đọc tổng số ví đã tạo, không thay đổi trạng thái.
    function vaultCount() external view returns (uint256) {
        return _layout().vaultCount;
    }

    /// @notice Mọi người đọc toàn bộ dữ liệu ví; đóng góp khớp thứ tự members, không thay đổi trạng thái.
    function getVault(uint256 vaultId) external view returns (VaultView memory result) {
        Vault storage v = _vault(vaultId);
        result.name = v.name;
        result.goalName = v.goalName;
        result.goalAmount = v.goalAmount;
        result.balance = v.balance;
        result.members = v.members;
        result.threshold = v.threshold;
        result.contributions = new uint128[](v.members.length);
        for (uint256 i; i < v.members.length; ++i) {
            result.contributions[i] = v.contributed[v.members[i]];
        }
        result.createdAt = v.createdAt;
    }

    /// @notice Mọi người đọc đóng góp trọn đời, kể cả thành viên đã rời ví; không thay đổi trạng thái.
    function contributionOf(uint256 vaultId, address member) external view returns (uint128) {
        return _vault(vaultId).contributed[member];
    }

    /// @notice Mọi người kiểm tra thành viên hiện tại của ví tồn tại; không thay đổi trạng thái.
    function isMember(uint256 vaultId, address member) external view returns (bool) {
        return _isMember(_vault(vaultId), member);
    }

    /// @notice Mọi người đọc trang ví hiện tại của user từ offset; limit được chặn ở 50, không ghi trạng thái.
    function vaultsOfPage(address user, uint256 offset, uint256 limit)
        external view returns (uint256[] memory results)
    {
        uint256[] storage ids = _layout().vaultsOf[user];
        if (limit > MAX_PAGE) limit = MAX_PAGE;
        if (offset >= ids.length) return new uint256[](0);
        uint256 size = ids.length - offset;
        if (size > limit) size = limit;
        results = new uint256[](size);
        for (uint256 i; i < size; ++i) {
            results[i] = ids[offset + i];
        }
    }

    /// @notice Mọi người đọc số đề xuất của một ví tồn tại, không thay đổi trạng thái.
    function proposalCount(uint256 vaultId) external view returns (uint256) {
        return _vault(vaultId).proposalCount;
    }

    /// @notice Mọi người đọc đề xuất, phiếu hiện tại và trạng thái suy ra; không thay đổi trạng thái lưu trữ.
    function getProposal(uint256 vaultId, uint256 proposalId) external view returns (ProposalView memory) {
        Vault storage v = _vault(vaultId);
        return _proposalView(v, _proposal(v, proposalId));
    }

    /// @notice Mọi người đọc cờ đã chấp thuận của địa chỉ, kể cả đã rời ví; không thay đổi trạng thái.
    function approvedBy(uint256 vaultId, uint256 proposalId, address member) external view returns (bool) {
        return _proposal(_vault(vaultId), proposalId).approvedBy[member];
    }

    /// @notice Mọi người đọc trang đề xuất theo id tăng dần từ offset + 1; limit được chặn ở 50, không ghi trạng thái.
    function getProposals(uint256 vaultId, uint256 offset, uint256 limit)
        external view returns (ProposalView[] memory results)
    {
        Vault storage v = _vault(vaultId);
        if (limit > MAX_PAGE) limit = MAX_PAGE;
        if (offset >= v.proposalCount) return new ProposalView[](0);
        uint256 size = v.proposalCount - offset;
        if (size > limit) size = limit;
        results = new ProposalView[](size);
        for (uint256 i; i < size; ++i) {
            results[i] = _proposalView(v, v.proposals[offset + i + 1]);
        }
    }

    /// @notice Mọi người đọc địa chỉ USDC được cố định khi khởi tạo, không thay đổi trạng thái.
    function usdc() external view returns (address) {
        return address(_layout().usdc);
    }

    /// @notice Chỉ owner lên lịch implementation có mã; thay lịch cũ sẽ bắt đầu lại thời gian chờ hai ngày.
    function scheduleUpgrade(address newImplementation) external onlyOwner {
        if (newImplementation == address(0)) revert ZeroAddress();
        if (newImplementation.code.length == 0) revert InvalidImplementation(newImplementation);
        Layout storage s = _layout();
        uint64 readyAt = _timestamp() + uint64(UPGRADE_DELAY);
        s.pendingImplementation = newImplementation;
        s.readyAt = readyAt;
        emit UpgradeScheduled(newImplementation, readyAt);
    }

    /// @notice Chỉ owner hủy lịch nâng cấp đang chờ; không thay logic hay chuyển tiền.
    function cancelUpgrade() external onlyOwner {
        Layout storage s = _layout();
        address implementation = s.pendingImplementation;
        if (implementation == address(0)) revert UpgradeNotScheduled();
        delete s.pendingImplementation;
        delete s.readyAt;
        emit UpgradeCancelled(implementation);
    }

    /// @notice Mọi người đọc implementation đã lên lịch và thời điểm được nâng cấp; không đổi trạng thái.
    function pendingUpgrade() external view returns (address implementation, uint64 readyAt) {
        Layout storage s = _layout();
        return (s.pendingImplementation, s.readyAt);
    }

    /// @notice Luôn cấm từ bỏ owner; chỉ bàn giao hai bước mới thay đổi được owner.
    function renounceOwnership() public pure override {
        revert RenounceDisabled();
    }

    /// @dev Chỉ owner nâng cấp đúng implementation đã lên lịch và đủ thời gian chờ; xóa lịch trước khi nâng cấp.
    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {
        Layout storage s = _layout();
        if (s.pendingImplementation == address(0)) revert UpgradeNotScheduled();
        if (newImplementation != s.pendingImplementation) revert UpgradeMismatch(newImplementation, s.pendingImplementation);
        if (block.timestamp < s.readyAt) revert UpgradeNotReady(s.readyAt);
        delete s.pendingImplementation;
        delete s.readyAt;
    }

    function _layout() private pure returns (Layout storage s) {
        assembly ("memory-safe") {
            s.slot := STORAGE_LOCATION
        }
    }

    function _vault(uint256 vaultId) private view returns (Vault storage v) {
        Layout storage s = _layout();
        if (vaultId == 0 || vaultId > s.vaultCount) revert VaultNotFound(vaultId);
        return s.vaults[vaultId];
    }

    function _memberVault(uint256 vaultId) private view returns (Vault storage v) {
        v = _vault(vaultId);
        if (!_isMember(v, msg.sender)) revert NotMember(vaultId, msg.sender);
    }

    function _proposal(Vault storage v, uint256 proposalId) private view returns (Proposal storage p) {
        if (proposalId == 0 || proposalId > v.proposalCount) revert ProposalNotFound(proposalId);
        return v.proposals[proposalId];
    }

    function _isMember(Vault storage v, address member) private view returns (bool) {
        for (uint256 i; i < v.members.length; ++i) {
            if (v.members[i] == member) return true;
        }
        return false;
    }

    function _validateName(string calldata name) private pure {
        if (bytes(name).length == 0 || bytes(name).length > 40) revert InvalidName(bytes(name).length);
    }

    function _validateInitialMembers(address[] calldata members, uint8 threshold) private view {
        uint256 n = members.length;
        if (n < 2 || n > MAX_MEMBERS) revert InvalidMemberCount(n);
        if (threshold < 2 || threshold > n) revert InvalidThreshold(threshold, n);
        bool containsCaller = false;
        for (uint256 i; i < n; ++i) {
            if (members[i] == address(0)) revert ZeroAddress();
            if (members[i] == msg.sender) containsCaller = true;
            for (uint256 j; j < i; ++j) {
                if (members[j] == members[i]) revert DuplicateMember(members[i]);
            }
        }
        if (!containsCaller) revert NotMember(_layout().vaultCount + 1, msg.sender);
    }

    function _validateAction(Vault storage v, Kind kind, address target, uint128 amount) private view {
        if (kind == Kind.Withdraw) {
            if (target == address(0)) revert ZeroAddress();
            // Rút về chính hợp đồng sẽ trừ số dư ví mà không chuyển USDC đi đâu, nên bị cấm.
            if (target == address(this)) revert InvalidRecipient(target);
            if (amount == 0) revert InvalidAmount(amount);
        } else if (kind == Kind.AddMember) {
            if (target == address(0)) revert ZeroAddress();
            if (_isMember(v, target)) revert AlreadyMember(target);
            if (v.members.length >= MAX_MEMBERS) revert InvalidMemberCount(v.members.length);
        } else if (kind == Kind.RemoveMember) {
            if (!_isMember(v, target)) revert MemberNotFound(target);
            if (v.members.length <= 2) revert InvalidMemberCount(v.members.length);
            if (v.threshold > v.members.length - 1) revert InvalidThreshold(v.threshold, v.members.length - 1);
        } else {
            if (amount < 2 || amount > v.members.length) revert InvalidThreshold(amount, v.members.length);
        }
    }

    function _addMember(Layout storage s, Vault storage v, uint256 vaultId, address member) private {
        v.members.push(member);
        s.vaultsOf[member].push(vaultId);
        s.vaultIndexPlusOne[member][vaultId] = s.vaultsOf[member].length;
        emit MemberAdded(vaultId, member);
    }

    function _removeMember(Vault storage v, uint256 vaultId, address member) private {
        for (uint256 i; i < v.members.length; ++i) {
            if (v.members[i] == member) {
                v.members[i] = v.members[v.members.length - 1];
                v.members.pop();
                break;
            }
        }
        Layout storage s = _layout();
        uint256[] storage ids = s.vaultsOf[member];
        uint256 indexPlusOne = s.vaultIndexPlusOne[member][vaultId];
        // Mọi thành viên đều có chỉ mục (được ghi khi vào ví), nên không cần quét vòng lặp.
        if (indexPlusOne == 0) revert MemberNotFound(member);
        uint256 index = indexPlusOne - 1;
        uint256 lastIndex = ids.length - 1;
        if (index != lastIndex) {
            uint256 movedId = ids[lastIndex];
            ids[index] = movedId;
            s.vaultIndexPlusOne[member][movedId] = indexPlusOne;
        }
        ids.pop();
        delete s.vaultIndexPlusOne[member][vaultId];
        // Giữ nguyên đóng góp trọn đời và các phiếu cũ theo địa chỉ như bố cục thiết kế.
        emit MemberRemoved(vaultId, member);
    }

    function _requireActive(Proposal storage p, uint256 vaultId, uint256 proposalId) private view {
        if (p.status != Status.Pending) revert ProposalNotPending(vaultId, proposalId);
        if (block.timestamp > p.expiresAt) revert ProposalExpired(vaultId, proposalId);
    }

    function _currentApprovals(Vault storage v, Proposal storage p) private view returns (uint8 count) {
        for (uint256 i; i < v.members.length; ++i) {
            if (p.approvedBy[v.members[i]]) ++count;
        }
    }

    function _proposalView(Vault storage v, Proposal storage p) private view returns (ProposalView memory result) {
        result.kind = p.kind;
        result.proposer = p.proposer;
        if (p.kind == Kind.Withdraw) {
            result.to = p.target;
            result.amount = p.amount;
        } else if (p.kind == Kind.AddMember || p.kind == Kind.RemoveMember) {
            result.memberArg = p.target;
        } else {
            result.newThreshold = uint8(p.amount);
        }
        result.reason = p.reason;
        result.createdAt = p.createdAt;
        result.expiresAt = p.expiresAt;
        result.status = p.status;
        result.currentApprovals = _currentApprovals(v, p);
        if (p.status == Status.Executed) result.state = ProposalState.Executed;
        else if (p.status == Status.Cancelled) result.state = ProposalState.Cancelled;
        else if (block.timestamp > p.expiresAt) result.state = ProposalState.Expired;
        else if (result.currentApprovals >= v.threshold) result.state = ProposalState.Ready;
        else result.state = ProposalState.Waiting;
    }

    function _emitProposalCreated(uint256 vaultId, uint256 proposalId, Proposal storage p) private {
        emit ProposalCreated(vaultId, proposalId, p.proposer, p.kind, p.target, p.amount, p.reason, p.expiresAt);
    }

    function _timestamp() private view returns (uint64) {
        if (block.timestamp > type(uint64).max - PROPOSAL_LIFETIME) revert TimestampOverflow(block.timestamp);
        return uint64(block.timestamp);
    }
}
