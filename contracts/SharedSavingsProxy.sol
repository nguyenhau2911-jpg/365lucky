// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";

/// @title SharedSavingsProxy
/// @notice Proxy ERC-1967 cho ví chung; mọi thao tác ứng dụng được chuyển tiếp tới implementation.
/// @custom:upgrade-strategy ERC-1967 proxy; the implementation is changed only through the implementation's UUPS upgrade path
/// @dev Chỉ owner của implementation được nâng cấp qua UUPS tới implementation đã lên lịch và chờ đủ hai ngày;
/// logic mới phải giữ tương thích namespace EIP-7201, chỉ nối thêm trường và không đổi trường lưu trữ đã có.
/// @dev Giả định bảo mật: owner của logic có thể nâng cấp và lấy toàn bộ tiền sau thời gian chờ hai ngày;
/// dữ liệu khởi tạo phải đặt đúng USDC và owner ngay khi triển khai để không để proxy chưa được khởi tạo.
contract SharedSavingsProxy is ERC1967Proxy {
    /// @notice Bất kỳ người triển khai nào tạo proxy và gọi data để khởi tạo nguyên tử; không nhận tiền native.
    /// @param implementation Địa chỉ logic SharedSavings đã triển khai.
    /// @param data Calldata initialize(address,address), không được để trống theo quy tắc OZ 5.6.1.
    constructor(address implementation, bytes memory data) ERC1967Proxy(implementation, data) {}
}
