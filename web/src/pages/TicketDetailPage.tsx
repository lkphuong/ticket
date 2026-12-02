import { useTicketDetail } from '../state/useTicketQueries.ts';
import { ApiError } from '../lib/apiClient.ts';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton.tsx';
import { ErrorState } from '../components/ui/ErrorState.tsx';
import { useState } from "react";
import type { ReactNode } from "react";
import { useLocation, useParams } from "react-router-dom";
import type { TicketPriority, TicketStatus } from "../domain/ticket.ts";
import { formatDate, formatDateTime } from "../lib/formatDate.ts";
import { isWaitingOnViewer } from "../lib/ticketInbox.ts";
import { ticketListViewerKey } from "../lib/ticketListQuery.ts";
import type { TicketListReturn } from "../lib/ticketListQuery.ts";
import { calculateTicketSla } from "../lib/ticketSla.ts";
import { useToast } from "../lib/toastContext.ts";
import type { ToastTone } from "../lib/toastContext.ts";
import { AttachmentList } from "../components/tickets/AttachmentList.tsx";
import { CommentForm } from "../components/tickets/CommentForm.tsx";
import { CommentThread } from "../components/tickets/CommentThread.tsx";
import { MineBadge } from "../components/tickets/MineBadge.tsx";
import { PriorityBadge } from "../components/tickets/PriorityBadge.tsx";
import { StatusBadge } from "../components/tickets/StatusBadge.tsx";
import { ActivityLog } from "../components/tickets/ActivityLog.tsx";
import { TicketActions } from "../components/tickets/TicketActions.tsx";
import { Button } from "../components/ui/Button.tsx";
import { ButtonLink } from "../components/ui/ButtonLink.tsx";
import { Icon } from "../components/ui/Icon.tsx";
import { TicketPrintSheet } from "../components/tickets/TicketPrintSheet.tsx";
import { TicketTimeline } from "../components/tickets/TicketTimeline.tsx";
import { DepartmentLabel } from "../components/ui/DepartmentLabel.tsx";
import { Panel } from "../components/ui/Panel.tsx";
import { TabbedPanel } from "../components/ui/TabbedPanel.tsx";
import { useTickets } from "../state/useTickets.ts";
import { NotFoundPage } from "./NotFoundPage.tsx";

interface FactProps {
  label: string;
  children: ReactNode;
}

function Fact({ label, children }: FactProps) {
  return (
    <div className="px-4 py-3">
      <dt className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
        {label}
      </dt>
      <dd className="mt-1 text-sm text-ink">{children}</dd>
    </div>
  );
}

interface RequestSectionProps {
  label: string;
  body: string;
}

function RequestSection({ label, body }: RequestSectionProps) {
  return (
    <div className="rounded-[10px] border border-line bg-canvas p-3.5">
      <p className="mb-1 text-xs font-bold text-ink uppercase tracking-wider">
        {label}
      </p>
      <p className="max-w-prose text-sm leading-relaxed whitespace-pre-wrap text-ink">
        {body}
      </p>
    </div>
  );
}

export function TicketDetailPage() {
  const { ticketId } = useParams();
  const { state } = useLocation();
  const {
    viewer,
    changeStatus,
    assignTicket,
    confirmResult,
    approveResult,
    rejectApproval,
    addComment,
    changePriority,
    changeDueDate,
    cancelTicket,
    reopenTicket,
  } = useTickets();
  const { notify } = useToast();
  const [now] = useState(() => new Date());
  const detail = useTicketDetail(ticketId);
  const ticket = detail.data;
  const listReturn = state as TicketListReturn | null;
  const returnToList = listReturn?.state?.viewerId === ticketListViewerKey(viewer) ? listReturn : null;

  if (!ticketId || (detail.error instanceof ApiError && detail.error.status === 404)) return <NotFoundPage />;
  if (detail.isPending) return <LoadingSkeleton label="Đang tải chi tiết yêu cầu" />;
  if (!ticket) return <ErrorState title="Không tải được yêu cầu" description={detail.error?.message ?? 'Vui lòng thử lại.'} onRetry={() => void detail.refetch()} />;

  const sla = calculateTicketSla(ticket, now);

  function copyToClipboard(text: string, successMessage: string) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => {
          notify(successMessage, "info");
        })
        .catch(() => {
          notify("Không thể sao chép tự động", "error");
        });
    } else {
      notify(successMessage, "info");
    }
  }

  // Shows the refusal reason when the lifecycle rules reject the action, otherwise the success message
  function report(error: string | null, successMessage: string, tone: ToastTone = "info") {
    if (error) notify(error, "error");
    else notify(successMessage, tone);
    return error;
  }

  async function handleAssign(assigneeId: string, assigneeName: string) {
    const err = await assignTicket(ticket!.id, assigneeId);
    return report(err, `Đã phân công xử lý cho ${assigneeName}`, "success");
  }

  async function handleChangeStatus(status: TicketStatus) {
    const err = await changeStatus(ticket!.id, status);
    return report(err, "Đã cập nhật trạng thái tiến độ");
  }

  async function handleConfirm(rating: number, feedback?: string) {
    const err = await confirmResult(ticket!.id, rating, feedback);
    return report(err, "Đã nghiệm thu, chờ Trưởng phòng duyệt", "success");
  }

  async function handleApprove() {
    const err = await approveResult(ticket!.id);
    return report(err, "Đã duyệt nghiệm thu và đóng yêu cầu", "success");
  }

  async function handleRejectApproval(reason: string) {
    const err = await rejectApproval(ticket!.id, reason);
    return report(err, "Đã từ chối duyệt, yêu cầu quay lại xử lý", "info");
  }

  async function handleReopen(reason: string) {
    const err = await reopenTicket(ticket!.id, ticket!.status, reason);
    return report(err, "Đã yêu cầu xử lý lại", "info");
  }

  async function handleChangePriority(priority: TicketPriority) {
    const err = await changePriority(ticket!.id, priority);
    return report(err, "Đã cập nhật mức độ ưu tiên");
  }

  async function handleChangeDueDate(dueDate: string) {
    const err = await changeDueDate(ticket!.id, dueDate);
    return report(err, `Đã điều chỉnh thời hạn đến ngày ${formatDate(dueDate)}`);
  }

  async function handleCancelTicket(reason: string) {
    const err = await cancelTicket(ticket!.id, reason);
    return report(err, "Đã hủy yêu cầu điều phối", "info");
  }

  return (
    <>
      <TicketPrintSheet ticket={ticket} printedAt={now} />
      <div className="print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
          <ButtonLink to={returnToList?.to ?? "/tickets"} state={returnToList?.state} variant="secondary" size="sm">
            <Icon name="chevronLeft" className="size-3.5" />
            Quay lại danh sách yêu cầu hỗ trợ
          </ButtonLink>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Icon name="printer" className="size-3.5" />
              In phiếu yêu cầu
            </Button>
            <Button variant="secondary" size="sm" onClick={() => copyToClipboard(ticket.code, `Đã sao chép mã ${ticket.code}`)}>
              <Icon name="copy" className="size-3.5" />
              Sao chép mã yêu cầu
            </Button>
            <Button variant="secondary" size="sm" onClick={() => copyToClipboard(window.location.href, "Đã sao chép liên kết yêu cầu")}>
              <Icon name="link" className="size-3.5" />
              Sao chép liên kết
            </Button>
          </div>
        </div>

        <header className="mt-4 mb-6">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
            <span className="sr-only">
              Phòng {ticket.fromDepartment} gửi đến {ticket.toDepartment}
            </span>
            <DepartmentLabel department={ticket.fromDepartment} />
            <Icon name="chevronRight" className="size-4 text-ink-muted" />
            <DepartmentLabel department={ticket.toDepartment} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold tracking-wider text-ink-muted">
              {ticket.code}
            </span>
            <h1 className="w-full text-2xl font-bold tracking-tight text-ink md:w-auto">
              {ticket.title}
            </h1>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
            <span className={`rounded px-2 py-0.5 text-xs ${sla.toneClass}`}>
              {sla.label}
            </span>
            {isWaitingOnViewer(ticket, viewer) && <MineBadge />}
          </div>
        </header>

        {ticket.cancelReason && (
          <div className="mb-6 rounded-[10px] border border-brick-500/30 bg-brick-100/30 p-4">
            <p className="text-xs font-bold text-brick-700 uppercase tracking-wider">
              Yêu cầu đã bị hủy
            </p>
            <p className="mt-1 text-sm text-ink">{ticket.cancelReason}</p>
          </div>
        )}

        {ticket.rating !== undefined && (
          <div className="mb-6 rounded-[10px] border border-moss-700/30 bg-moss-100/20 p-4">
            <p className="text-xs font-bold text-moss-700 uppercase tracking-wider">
              Kết quả nghiệm thu
            </p>
            <p className="mt-1 text-sm font-semibold text-ink">
              Mức độ hài lòng của người gửi: {ticket.rating} / 5
            </p>
            {ticket.feedback && (
              <p className="mt-1 text-xs italic text-ink-muted">
                "{ticket.feedback}"
              </p>
            )}
          </div>
        )}

        {/* On narrow screens the columns dissolve so actions and facts come first; from lg they become two columns */}
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
            <div className="order-3">
            <Panel title="Nội dung yêu cầu chi tiết">
              <div className="flex flex-col gap-4 px-4 py-4">
                <div>
                  <p className="mb-1 text-xs font-bold text-ink-muted uppercase tracking-wider">
                    Mô tả công việc
                  </p>
                  <p className="max-w-prose text-sm leading-relaxed whitespace-pre-wrap text-ink">
                    {ticket.description}
                  </p>
                </div>

                {ticket.purpose && (
                  <RequestSection
                    label="Mục đích nghiệp vụ"
                    body={ticket.purpose}
                  />
                )}
                {ticket.expectedResult && (
                  <RequestSection
                    label="Kết quả bàn giao mong muốn"
                    body={ticket.expectedResult}
                  />
                )}

                <div>
                  <p className="mb-2 text-xs font-bold text-ink-muted uppercase tracking-wider">
                    Hồ sơ tài liệu đính kèm ({ticket.attachments.length})
                  </p>
                  <AttachmentList attachments={ticket.attachments} />
                </div>
              </div>
            </Panel>

            </div>

            <div className="order-4">
              <TabbedPanel
                ariaLabel="Trao đổi và nhật ký hoạt động"
                tabs={[
                  {
                    id: "comments",
                    label: `Trao đổi (${ticket.comments.length})`,
                    content: (
                      <>
                        <div className="max-h-[32rem] overflow-y-auto overscroll-contain">
                          <CommentThread comments={ticket.comments} />
                        </div>
                        <CommentForm
                          key={ticket.id}
                          onSubmit={async (body, attachments) => {
                            const err = await addComment(ticket.id, body, attachments);
                            return report(err, "Đã gửi phản hồi thành công");
                          }}
                        />
                      </>
                    ),
                  },
                  { id: "activity", label: "Nhật ký hoạt động", content: <ActivityLog ticket={ticket} /> },
                ]}
              />
            </div>
          </div>

          <div className="contents lg:flex lg:flex-col lg:gap-6">
            <div className="order-1">
            <Panel title="Thao tác điều phối">
              <TicketActions
                key={ticket.id}
                ticket={ticket}
                viewer={viewer}
                onAssign={handleAssign}
                onChangeStatus={handleChangeStatus}
                onConfirm={handleConfirm}
                onApprove={handleApprove}
                onRejectApproval={handleRejectApproval}
                onReopen={handleReopen}
                onChangePriority={handleChangePriority}
                onChangeDueDate={handleChangeDueDate}
                onCancelTicket={handleCancelTicket}
              />
            </Panel>

            </div>

            <div className="order-2">
            <Panel title="Thông tin chi tiết">
              <dl className="divide-y divide-line text-xs">
                <Fact label="Người gửi yêu cầu">
                  {ticket.requesterName}
                  <span className="mt-1 block">
                    <DepartmentLabel department={ticket.fromDepartment} />
                  </span>
                </Fact>
                <Fact label="Phòng ban tiếp nhận">
                  <DepartmentLabel department={ticket.toDepartment} />
                </Fact>
                <Fact label="Chuyên viên xử lý">
                  {ticket.assigneeName ?? "Chưa phân công"}
                </Fact>
                <Fact label="Hạn hoàn thành SLA">
                  <span
                    className={sla.isOverdue ? "font-bold text-brick-700" : ""}
                  >
                    {ticket.dueDate
                      ? formatDate(ticket.dueDate)
                      : "Không có hạn"}
                  </span>
                </Fact>
                <Fact label="Thời điểm khởi tạo">
                  {formatDateTime(ticket.createdAt)}
                </Fact>
                <Fact label="Cập nhật gần nhất">
                  {formatDateTime(ticket.updatedAt)}
                </Fact>
              </dl>
            </Panel>
            </div>

            <div className="order-5">
            <Panel title="Tiến trình xử lý">
              <TicketTimeline ticket={ticket} />
            </Panel>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
