import { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { ApiError } from "../../lib/apiClient.ts";
import { useToast } from "../../lib/toastContext.ts";
import { useAuth } from "../../state/useAuth.ts";
import { CONTROL_CLASS } from "../ui/controlStyles.ts";
import { FormField } from "../ui/FormField.tsx";
import { SakugaProgress } from "../sakuga/SakugaProgress.tsx";
import { SakugaSubmitButton } from "../sakuga/SakugaSubmitButton.tsx";
import { SakugaTextField } from "../sakuga/SakugaTextField.tsx";
import { useSakugaProgress } from "../sakuga/useSakugaProgress.ts";

const INVALID_CREDENTIALS_MESSAGE =
  "Mã nhân viên hoặc mật khẩu chưa đúng. Vui lòng kiểm tra và thử lại.";
const ACCOUNT_LOCKED_MESSAGE =
  "Tài khoản đang bị khóa. Vui lòng liên hệ bộ phận quản trị hệ thống để được mở khóa.";
const SESSION_EXPIRED_MESSAGE =
  "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
const CONNECTION_FAILED_MESSAGE =
  "Không thể đăng nhập lúc này. Vui lòng thử lại sau.";
const ACCOUNT_LOCKED_CODE = "AccountLocked";
const UNAUTHORIZED_CODE = "Unauthorized";
const ACCOUNT_NO_DEPARTMENT_CODE = "AccountNoDepartment";

// Turns a failed sign in into the sentence shown to the employee; server wording is used only for account setup problems
function describeLoginFailure(error: unknown): string {
  if (!(error instanceof ApiError)) return CONNECTION_FAILED_MESSAGE;
  if (error.code === UNAUTHORIZED_CODE) return INVALID_CREDENTIALS_MESSAGE;
  if (error.code === ACCOUNT_LOCKED_CODE) return ACCOUNT_LOCKED_MESSAGE;
  if (error.code === ACCOUNT_NO_DEPARTMENT_CODE) return error.message;
  return CONNECTION_FAILED_MESSAGE;
}

export function LoginForm() {
  const { login, sessionExpired } = useAuth();
  const { notify } = useToast();
  const { control, handleSubmit, resetField, setError, formState } = useForm({ defaultValues: { saleCode: "", pin: "" } });
  const [saleCode, pin] = useWatch({ control, name: ["saleCode", "pin"] });
  const progress = useSakugaProgress();
  const isSubmitting = formState.isSubmitting || progress.value !== null;

  useEffect(() => {
    if (sessionExpired) notify(SESSION_EXPIRED_MESSAGE, "info");
  }, [sessionExpired, notify]);

  const submit = handleSubmit(async ({ saleCode, pin }) => {
    if (!saleCode.trim() || !pin || !progress.start()) return;
    try {
      await login(saleCode.trim(), pin, progress.finish);
    } catch (error: unknown) {
      notify(describeLoginFailure(error), "error");
      resetField("pin");
      if (error instanceof ApiError && error.code === UNAUTHORIZED_CODE) setError("pin", { message: INVALID_CREDENTIALS_MESSAGE });
    } finally {
      progress.reset();
    }
  });

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-3xl text-ink">Đăng nhập</h2>
        <p className="text-sm text-ink-muted">
          Dùng mã nhân viên và mật khẩu đã được cấp.
        </p>
      </div>

      <FormField id="sale-code" label="Mã nhân viên">
        <Controller control={control} name="saleCode" render={({ field }) => (
          <SakugaTextField
            label="Mã nhân viên"
            type="text"
            name="sale-code"
            autoComplete="username"
            value={field.value}
            onChange={field.onChange}
            fallback={
              <input
                id="sale-code"
                type="text"
                ref={field.ref}
                required
                autoFocus
                autoComplete="username"
                value={field.value}
                onChange={field.onChange}
                className={CONTROL_CLASS}
              />
            }
          />
        )} />
      </FormField>

      <FormField id="pin" label="Mật khẩu" error={formState.errors.pin?.message}>
        <Controller control={control} name="pin" render={({ field }) => (
          <SakugaTextField
            label="Mật khẩu"
            type="password"
            name="pin"
            autoComplete="current-password"
            value={field.value}
            onChange={field.onChange}
            fallback={
              <input
                id="pin"
                type="password"
                ref={field.ref}
                required
                autoComplete="current-password"
                value={field.value}
                onChange={field.onChange}
                className={CONTROL_CLASS}
              />
            }
          />
        )} />
      </FormField>

      <SakugaSubmitButton fullWidth disabled={isSubmitting || saleCode.trim() === "" || pin === ""}>
        {isSubmitting ? "Đang đăng nhập..." : "Đăng nhập"}
      </SakugaSubmitButton>

      {progress.value !== null && (
        <SakugaProgress label="Đang xác thực tài khoản" value={progress.value} onDone={progress.onDone} />
      )}

      <p className="border-t border-line pt-3 text-center text-sm text-ink-muted">
        Quên mật khẩu hoặc chưa có tài khoản? Vui lòng liên hệ phòng Nhân sự.
      </p>
    </form>
  );
}
