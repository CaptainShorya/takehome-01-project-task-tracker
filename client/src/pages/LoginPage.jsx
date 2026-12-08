import { Alert, Button, Center, Paper, PasswordInput, Stack, Text, TextInput, Title } from '@mantine/core';
import { loginSchema } from '@tt/shared';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { useLogin, useMe } from '../api/auth.js';

/** Only allow redirects to paths inside this app (never "//other-site.com"). */
function safeNextPath(raw) {
  return raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\') ? raw : '/';
}

/** True once `active` has stayed true for `ms`: used to explain a slow free-tier cold start. */
function useSlowFlag(active, ms) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) {
      setSlow(false);
      return undefined;
    }
    const timer = setTimeout(() => setSlow(true), ms);
    return () => clearTimeout(timer);
  }, [active, ms]);
  return slow;
}

export default function LoginPage() {
  const { data: user } = useMe();
  const login = useLogin();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNextPath(searchParams.get('next'));

  const [values, setValues] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const slow = useSlowFlag(login.isPending, 3000);

  if (user) return <Navigate to={next} replace />;

  function update(field) {
    return (event) => {
      // Read the value now: React clears event.currentTarget once the handler returns, and the
      // setValues updater below may run after that.
      const { value } = event.currentTarget;
      setValues((v) => ({ ...v, [field]: value }));
    };
  }

  function onSubmit(event) {
    event.preventDefault();
    // Same rules as the server. This only gives faster feedback; the server still checks.
    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      const errors = {};
      for (const issue of parsed.error.issues) errors[issue.path[0]] ??= issue.message;
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    login.mutate(parsed.data, { onSuccess: () => navigate(next, { replace: true }) });
  }

  return (
    <Center mih="100vh" p="md" bg="gray.0">
      <Paper withBorder shadow="sm" p="xl" radius="md" w="100%" maw={400}>
        <form onSubmit={onSubmit} noValidate>
          <Stack>
            <div>
              <Title order={2}>Sign in</Title>
              <Text c="dimmed" size="sm">
                Task Tracker
              </Text>
            </div>

            {login.isError && (
              <Alert color="red" role="alert">
                {login.error.message}
              </Alert>
            )}

            <TextInput
              label="Email"
              type="email"
              autoComplete="email"
              required
              value={values.email}
              onChange={update('email')}
              error={fieldErrors.email}
            />
            <PasswordInput
              label="Password"
              autoComplete="current-password"
              required
              value={values.password}
              onChange={update('password')}
              error={fieldErrors.password}
            />

            <Button type="submit" loading={login.isPending} fullWidth>
              Sign in
            </Button>

            {slow && (
              <Text size="sm" c="dimmed" role="status">
                Waking up the server… the free hosting tier sleeps when idle, so the first sign-in can take up
                to a minute.
              </Text>
            )}
          </Stack>
        </form>
      </Paper>
    </Center>
  );
}
