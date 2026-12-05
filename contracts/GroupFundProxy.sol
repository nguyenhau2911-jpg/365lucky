// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";

/// @title GroupFundProxy
/// @notice Proxy ERC-1967 cho quỹ nhóm; mọi thao tác ứng dụng chuyển tiếp tới implementation.
/// @custom:upgrade-strategy ERC-1967 proxy; implementation changes only through the implementation's timelocked UUPS upgrade path
/// @dev Giả định bảo mật: owner có thể thay logic và lấy toàn bộ tiền sau hai ngày;
/// khởi tạo nguyên tử với đúng USDC và owner, giữ tương thích namespace ERC-7201 khi nâng cấp.
contract GroupFundProxy is ERC1967Proxy {
    /// @notice Tạo proxy và gọi dữ liệu khởi tạo ngay; không nhận tiền native.
    /// @param implementation Địa chỉ logic GroupFund đã triển khai và khóa khởi tạo trực tiếp.
    /// @param data Calldata initialize(address,address), không để trống theo quy tắc OZ 5.6.1.
    constructor(address implementation, bytes memory data) ERC1967Proxy(implementation, data) {}
}
