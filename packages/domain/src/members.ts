import type { Viewer } from './ticket.ts'

export interface Member extends Viewer {
  username: string
}

// Synthetic directory standing in for the future user service
export const MEMBERS: Member[] = [
  { username: 'minhanh', name: 'Nguyễn Minh Anh', departments: ['Kinh doanh'], isDepartmentHead: false },
  { username: 'quocbao', name: 'Trần Quốc Bảo', departments: ['Kinh doanh'], isDepartmentHead: true },
  { username: 'thuha', name: 'Lê Thu Hà', departments: ['Kế toán'], isDepartmentHead: false },
  { username: 'bichngoc', name: 'Ngô Bích Ngọc', departments: ['Kế toán'], isDepartmentHead: true },
  { username: 'giahuy', name: 'Hoàng Gia Huy', departments: ['Công nghệ thông tin'], isDepartmentHead: false },
  { username: 'vankhoa', name: 'Đặng Văn Khoa', departments: ['Công nghệ thông tin'], isDepartmentHead: true },
  { username: 'khanhlinh', name: 'Phạm Khánh Linh', departments: ['Marketing'], isDepartmentHead: true },
  { username: 'hoangnam', name: 'Đỗ Hoàng Nam', departments: ['Pháp chế'], isDepartmentHead: true },
  { username: 'maiphuong', name: 'Bùi Mai Phương', departments: ['Hành chính'], isDepartmentHead: true },
  { username: 'thanhtung', name: 'Vũ Thanh Tùng', departments: ['Vận hành'], isDepartmentHead: true },
  { username: 'thilan', name: 'Mai Thị Lan', departments: ['Nhân sự'], isDepartmentHead: true },
  { username: 'hongnhung', name: 'Lý Hồng Nhung', departments: ['Nhân sự'], isDepartmentHead: false },
  { username: 'minhtuan', name: 'Cao Minh Tuấn', departments: ['Pháp chế'], isDepartmentHead: false },
  { username: 'thiyen', name: 'Phan Thị Yến', departments: ['Hành chính'], isDepartmentHead: false },
  { username: 'duclong', name: 'Trịnh Đức Long', departments: ['Vận hành'], isDepartmentHead: false },
  { username: 'haidang', name: 'Nguyễn Hải Đăng', departments: ['Hành chính'], isDepartmentHead: false, isExecutive: true },
  { username: 'quangvinh', name: 'Lương Quang Vinh', departments: ['Kinh doanh'], isDepartmentHead: false },
  { username: 'baotran', name: 'Tạ Bảo Trân', departments: ['Kế toán'], isDepartmentHead: false },
  { username: 'tuananh', name: 'Chu Tuấn Anh', departments: ['Công nghệ thông tin'], isDepartmentHead: false },
  { username: 'ngocdiep', name: 'Kiều Ngọc Diệp', departments: ['Marketing'], isDepartmentHead: false },
  { username: 'thanhhai', name: 'Võ Thanh Hải', departments: ['Pháp chế'], isDepartmentHead: false },
  { username: 'myduyen', name: 'Lâm Mỹ Duyên', departments: ['Hành chính'], isDepartmentHead: false },
  { username: 'ducminh', name: 'Âu Đức Minh', departments: ['Vận hành'], isDepartmentHead: false },
  { username: 'thuyvy', name: 'Hồ Thúy Vy', departments: ['Nhân sự'], isDepartmentHead: false },
  { username: 'thutrang', name: 'Đinh Thu Trang', departments: ['Marketing'], isDepartmentHead: false },
]
