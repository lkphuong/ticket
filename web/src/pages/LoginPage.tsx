import { AuthLayout } from '../components/auth/AuthLayout.tsx'
import { LoginForm } from '../components/auth/LoginForm.tsx'

// Accounts are issued by the company directory, so signing in is the only entry point
export function LoginPage() {
  return (
    <AuthLayout>
      <LoginForm />
    </AuthLayout>
  )
}
