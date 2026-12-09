import { AppShell, Badge, Burger, Button, Group, NavLink, Text, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { useLogout, useMe } from '../api/auth.js';
import { useAlertCount } from '../api/dashboard.js';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard' },
  { to: '/my-tasks', label: 'My tasks' },
  { to: '/tasks', label: 'Tasks' },
  { to: '/projects', label: 'Projects' },
  { to: '/alerts', label: 'Alerts' },
];

function isActive(pathname, to) {
  return to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`);
}

/** The signed-in shell: header with user and sign-out, side navigation, and the current page. */
export default function AppLayout() {
  const { data: user } = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const alertCount = useAlertCount().data ?? 0;
  const queryClient = useQueryClient();
  // Moving to another page refreshes the badge (it also refreshes after changes and every 60 seconds).
  useEffect(() => {
    queryClient.invalidateQueries({ queryKey: ['alerts', 'count'] });
  }, [pathname, queryClient]);
  const [navOpen, { toggle: toggleNav, close: closeNav }] = useDisclosure(false);

  function signOut() {
    logout.mutate(undefined, { onSettled: () => navigate('/login', { replace: true }) });
  }

  return (
    <AppShell
      header={{ height: 56 }}
      navbar={{ width: 220, breakpoint: 'sm', collapsed: { mobile: !navOpen } }}
      padding="md"
    >
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger opened={navOpen} onClick={toggleNav} hiddenFrom="sm" size="sm" aria-label="Toggle navigation" />
            <Title order={4}>Task Tracker</Title>
          </Group>
          <Group gap="sm" wrap="nowrap">
            <Text size="sm" visibleFrom="xs">
              {user.name}
            </Text>
            <Badge variant="light" color={user.role === 'manager' ? 'grape' : 'gray'}>
              {user.role}
            </Badge>
            <Button variant="default" size="xs" onClick={signOut} loading={logout.isPending}>
              Sign out
            </Button>
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="xs" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            component={Link}
            to={item.to}
            label={item.label}
            active={isActive(pathname, item.to)}
            rightSection={
              item.to === '/alerts' && alertCount > 0 ? (
                <Badge color="red" size="sm" circle aria-label={`${alertCount} active alerts`}>
                  {alertCount}
                </Badge>
              ) : undefined
            }
            onClick={closeNav}
          />
        ))}
      </AppShell.Navbar>

      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
