import { Alert, Button, Center, Loader, Stack } from '@mantine/core';
import { Navigate, useLocation } from 'react-router';
import { useMe } from '../api/auth.js';

/** Renders its children only for a signed-in user; otherwise sends them to /login and back afterwards. */
export default function RequireAuth({ children }) {
  const { data: user, isPending, isError, error, refetch } = useMe();
  const location = useLocation();

  if (isPending) {
    return (
      <Center h="100vh">
        <Loader aria-label="Loading" />
      </Center>
    );
  }

  if (isError) {
    return (
      <Center h="100vh" p="md">
        <Stack maw={420}>
          <Alert color="red" title="Can't load the app">
            {error.message}
          </Alert>
          <Button onClick={() => refetch()}>Try again</Button>
        </Stack>
      </Center>
    );
  }

  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  return children;
}
