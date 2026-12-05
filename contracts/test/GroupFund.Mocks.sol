// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {GroupFund} from "../GroupFund.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";

/// @dev Upgrade target: the real GroupFund plus state appended in its OWN ERC-7201-style namespace.
contract GroupFundV2 is GroupFund {
    bytes32 private constant V2_SLOT = keccak256("lucky365.test.GroupFundV2");

    struct V2Layout {
        uint256 extra;
    }

    function _v2() private pure returns (V2Layout storage s) {
        bytes32 l = V2_SLOT;
        assembly {
            s.slot := l
        }
    }

    function initializeV2(uint256 x) external reinitializer(2) {
        _v2().extra = x;
    }

    function setExtra(uint256 x) external {
        _v2().extra = x;
    }

    function extra() external view returns (uint256) {
        return _v2().extra;
    }

    function version() external pure returns (uint256) {
        return 2;
    }
}

/// @dev Plain contract with code that is NOT a UUPS implementation (no proxiableUUID).
contract NotUUPS {
    function ping() external pure returns (uint256) {
        return 1;
    }
}

/// @dev 18-decimal token: must be rejected by initialize().
contract Token18 is ERC20 {
    constructor() ERC20("Wrong Dec", "WD") {}
}

/// @dev Contract with code but no decimals(): must be rejected by initialize().
contract NoDecimals {
    fallback() external {}
}

/// @dev Fee-on-transfer: a fee is burned only on transfers INTO `feeTarget` (so payouts are exact).
contract FeeToken is MockERC20 {
    address public feeTarget;
    uint256 public feeBps = 1000; // 10%

    function setFeeTarget(address t) external {
        feeTarget = t;
    }

    function setFeeBps(uint256 bps) external {
        feeBps = bps;
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0) && to == feeTarget) {
            uint256 fee = value * feeBps / 10_000;
            super._update(from, address(0), fee);
            value -= fee;
        }
        super._update(from, to, value);
    }
}

/// @dev Token that, once armed, calls back into `attacker` during the next real transfer.
contract ReenteringToken is MockERC20 {
    Attacker public attacker;
    bool public armed;

    function arm(Attacker a) external {
        attacker = a;
        armed = true;
    }

    function _update(address from, address to, uint256 value) internal override {
        super._update(from, to, value);
        if (armed && from != address(0) && to != address(0)) {
            armed = false;
            attacker.fire();
        }
    }
}

/// @dev A member contract. `exec` performs a normal call; `fire` (from the token) performs the re-entrant call.
contract Attacker {
    GroupFund public gf;
    ReenteringToken public token;
    bool public fired;
    bool public lastOk;
    bytes public lastRet;
    bytes public payload;

    constructor(GroupFund g, ReenteringToken t) {
        gf = g;
        token = t;
        t.approve(address(g), type(uint256).max);
    }

    function setPayload(bytes calldata p) external {
        payload = p;
    }

    function exec(bytes calldata data) external {
        (bool ok, bytes memory r) = address(gf).call(data);
        if (!ok) {
            assembly {
                revert(add(r, 32), mload(r))
            }
        }
    }

    function fire() external {
        require(msg.sender == address(token), "only token");
        fired = true;
        (lastOk, lastRet) = address(gf).call(payload);
    }
}
