import { ButtonLink } from '../components/ui/ButtonLink.tsx'
import { EmptyState } from '../components/ui/EmptyState.tsx'

export function NotFoundPage() {
  return (
    <div className="rounded-[12px] border border-line-strong bg-surface shadow-lift">
      <EmptyState
        title="Không tìm thấy trang hoặc yêu cầu"
        description="Đường dẫn truy cập không chính xác hoặc yêu cầu này không còn tồn tại trên hệ thống."
      />
      <div className="flex justify-center pb-8">
        <ButtonLink to="/tickets" variant="primary">
          Quay lại danh sách yêu cầu hỗ trợ
        </ButtonLink>
      </div>
    </div>
  )
}
