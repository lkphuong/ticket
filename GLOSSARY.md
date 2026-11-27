# VTDesk

Hệ thống điều phối yêu cầu dịch vụ nội bộ giữa các phòng ban, với trách nhiệm xử lý và cam kết thời gian rõ ràng.

## Language

**Ticket**:
Một yêu cầu dịch vụ do một phòng ban gửi đến phòng ban khác, đi qua vòng đời từ Mới đến Đã đóng. Tiếng Việt: Yêu cầu.
_Avoid_: Request, Case, Service Request

**Phòng gửi / Phòng tiếp nhận**:
Phòng đứng tên tạo Ticket và phòng chịu trách nhiệm xử lý Ticket. Người thuộc nhiều phòng phải chọn một Phòng gửi khi tạo; Phòng gửi khác Phòng tiếp nhận.
_Avoid_: Phòng nguồn, phòng đích

**Nhân viên**:
Người dùng của danh bạ công ty không thuộc nhóm `TTNV_TBP`, tạo Ticket và nghiệm thu kết quả. Có thể thuộc nhiều phòng ban; phòng đầu tiên theo mã phòng là phòng chính. Khi được giao một Ticket thì đóng vai Chuyên viên của Ticket đó.
_Avoid_: Staff, User

**Chuyên viên**:
Nhân viên đang được giao xử lý một Ticket. Không phải vai trò tài khoản riêng.
_Avoid_: Handler (như một vai trò)

**Trưởng phòng**:
Người thuộc nhóm `TTNV_TBP` của danh bạ công ty, quản lý mọi phòng ban mình thuộc về, nhận hàng đợi Ticket gửi đến phòng và phân công Chuyên viên.
_Avoid_: Quản lý, Manager

**Kết cục đóng**:
Lý do một Ticket ở trạng thái Đã đóng, hoặc Hoàn thành (đã nghiệm thu) hoặc Đã hủy. Đã hủy luôn có lý do. Không phải một trạng thái.
_Avoid_: Trạng thái Đã hủy

**Làm lại**:
Người gửi trả Ticket ở trạng thái Đã xử lý về Đang xử lý vì kết quả chưa đạt, trước khi nghiệm thu.
_Avoid_: Reopen (khi chưa đóng)

**Mở lại**:
Người gửi đưa Ticket đã đóng (Hoàn thành) về Đang xử lý trong thời hạn cho phép. Ticket Đã hủy không mở lại được.
_Avoid_: Làm lại (khi đã đóng)

**Nghiệm thu**:
Quy trình hai bước đưa Ticket Đã xử lý sang Đã đóng. Bước một: người gửi xác nhận kết quả và chấm CSAT, Ticket sang Chờ duyệt. Bước hai: Trưởng phòng của phòng gửi duyệt thì Ticket Đã đóng; từ chối (kèm lý do) thì Ticket về Đang xử lý và điểm CSAT bị xóa.
_Avoid_: Duyệt, xác nhận

**Chờ duyệt**:
Trạng thái sau khi người gửi đã nghiệm thu bước một, đang chờ Trưởng phòng của phòng gửi duyệt. Không còn là Ticket hoạt động.
_Avoid_: Chờ nghiệm thu

**CSAT**:
Điểm hài lòng nguyên từ 1 đến 5 do người gửi chấm khi nghiệm thu, kèm ghi chú tùy chọn.
_Avoid_: Rating, đánh giá

**SLA**:
Cam kết hạn xử lý của một Ticket, thể hiện qua hạn chót và trạng thái hạn (còn hạn, hôm nay, quá hạn, không hạn).
_Avoid_: Deadline

**Danh bạ công ty**:
Nguồn danh tính duy nhất (SQL Server): tài khoản đăng nhập, nhóm quyền và phòng ban. Ứng dụng chỉ đọc, không ghi ngược. Mỗi lần đăng nhập thành công, thành viên và phòng ban được đồng bộ vào kho cục bộ.
_Avoid_: Master data, CMS

**Mẫu yêu cầu**:
Khuôn nhập sẵn của một phòng tiếp nhận để người gửi khởi tạo Ticket nhanh và đủ thông tin.
_Avoid_: Template (trong lời nói)

**Luân chuyển**:
Việc Nhân viên rời một phòng ban để sang phòng ban khác. Nhân viên gửi yêu cầu và chọn phòng muốn rời nếu thuộc nhiều phòng; chỉ có hiệu lực khi Trưởng phòng của phòng bị rời xác nhận. Nhân viên đang phụ trách Ticket chưa xử lý xong tại phòng bị rời thì chưa được duyệt luân chuyển; các phòng còn lại giữ nguyên.
_Avoid_: Chuyển phòng, Transfer

**Thông báo**:
Bản ghi báo cho một người dùng về một sự kiện của Ticket liên quan. Có thể đẩy ra ngoài ứng dụng qua Firebase.
_Avoid_: Notification, alert
