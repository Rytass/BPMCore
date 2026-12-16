'use client';

import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import {
  Button,
  Drawer,
  Layout,
  Navigation,
  NavigationFooter,
  NavigationHeader,
  NavigationIconButton,
  NavigationOption,
  NavigationOptionCategory,
  NavigationUserMenu,
} from '@mezzanine-ui/react';
import {
  FilterIcon,
  FolderIcon,
  HomeIcon,
  LinkIcon,
  ListIcon,
  LogoutIcon,
  MenuIcon,
  MailIcon,
  MailUnreadIcon,
  SearchIcon,
  ShareIcon,
  SystemIcon,
  SwitchHorizontalIcon,
  UserIcon,
  type IconDefinition,
} from '@mezzanine-ui/icons';
import {
  BPMNotificationBellButton,
  isBPMAdminMember,
  useBPMMember,
  useBPMLogout,
  useBPMRoutes,
  useRouterAdapter,
  type BPMRoutes,
} from '@rytass/bpm-core-react';
import { useHostLanguage } from './host-language';
import { useHostNavigationState } from './host-navigation-state';
import styles from './host-layout.module.scss';

interface NavigationItem {
  readonly href: string;
  readonly icon: IconDefinition;
  readonly label: string;
  readonly requiresAdmin?: boolean;
}

interface NavigationGroup {
  readonly title: string;
  readonly items: readonly NavigationItem[];
}

function createNavigationGroups(routes: BPMRoutes): readonly NavigationGroup[] {
  return [
    {
      title: '我的工作',
      items: [
        { href: routes.dashboard(), icon: HomeIcon, label: '工作台' },
        { href: routes.inbox(), icon: MailUnreadIcon, label: '我的待簽' },
        { href: routes.sent(), icon: MailIcon, label: '我發起的' },
        { href: routes.cc(), icon: ShareIcon, label: '抄送給我' },
      ],
    },
    {
      title: '查詢與代理',
      items: [
        { href: routes.search(), icon: SearchIcon, label: '搜尋' },
        { href: routes.delegations(), icon: SwitchHorizontalIcon, label: '個人代理' },
        // 整合示範頁，不在 BPMRoutes 內，路徑直接寫死。
        { href: '/examples/filterable-expense', icon: FilterIcon, label: '欄位篩選示範' },
      ],
    },
    {
      title: '簽核設計',
      items: [
        { href: routes.templates(), icon: FolderIcon, label: '簽核模板', requiresAdmin: true },
        { href: routes.templateCategories(), icon: ListIcon, label: '模板分類', requiresAdmin: true },
      ],
    },
    {
      title: '系統管理',
      items: [
        { href: routes.adminOrgs(), icon: SystemIcon, label: '組織管理', requiresAdmin: true },
        { href: routes.adminUsers(), icon: UserIcon, label: '會員對照', requiresAdmin: true },
        { href: routes.adminDelegations(), icon: ShareIcon, label: '代理設定', requiresAdmin: true },
        { href: routes.adminWebhookEndpoints(), icon: LinkIcon, label: 'Webhook 端點', requiresAdmin: true },
        { href: routes.adminStuckInstances(), icon: SearchIcon, label: '卡住的案件', requiresAdmin: true },
      ],
    },
  ];
}

export interface HostLayoutProps {
  readonly children?: ReactNode;
}

/**
 * Reference host layout for embedding BPMCore views. Demonstrates the
 * recommended integration shape — host owns the `<Layout>` / `<Navigation>`
 * shell and composes BPM-provided widgets (`<BPMNotificationBellButton />`,
 * `useBPMLogout`, `useBPMMember`) into its own chrome. The nav mirrors the
 * structure BPM used to ship with internally; consumers are free to remap
 * or omit groups.
 */
export function HostLayout({ children }: HostLayoutProps): ReactElement {
  const router = useRouterAdapter();
  const routes = useBPMRoutes();
  const member = useBPMMember();
  const logout = useBPMLogout();
  const { language, setLanguage } = useHostLanguage();
  const navigation = useHostNavigationState();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isDrawerMode = navigation.mode === 'drawer';
  const isAdmin = isBPMAdminMember(member);
  const groups = createNavigationGroups(routes);
  const visibleGroups = groups
    .map((group) => ({
      title: group.title,
      items: group.items.filter((item) => !item.requiresAdmin || isAdmin),
    }))
    .filter((group) => group.items.length > 0);

  const navigationChildren = [
    <NavigationHeader key="header" title="BPM Admin">
      <img
        alt=""
        className={styles.logo}
        height={24}
        src="/rytass-logo.png"
        width={24}
      />
    </NavigationHeader>,
    ...visibleGroups.map((group) => (
      <NavigationOptionCategory key={group.title} title={group.title}>
        {group.items.map((item) => (
          <NavigationOption
            active={item.href === router.pathname}
            href={item.href}
            icon={item.icon}
            key={item.href}
            title={item.label}
          />
        ))}
      </NavigationOptionCategory>
    )),
    <NavigationFooter key="footer">
      <NavigationUserMenu
        options={[
          { id: 'notification-settings', name: '通知設定' },
          // Written in the language it switches to, so a reader of that
          // language can find it. It names messages, not the interface: the
          // BPM language covers publish-check and error messages, while the
          // pages and their labels stay in Traditional Chinese.
          language === 'en'
            ? { id: 'language:zh-TW', name: '訊息改用繁體中文' }
            : { id: 'language:en', name: 'Show messages in English' },
        ]}
        onSelect={(option): void => {
          if (option.id === 'notification-settings') {
            router.push(routes.notificationSettings());
          } else if (option.id === 'language:en') {
            setLanguage('en');
          } else if (option.id === 'language:zh-TW') {
            setLanguage('zh-TW');
          }
        }}
      >
        {member?.name ?? ''}
      </NavigationUserMenu>
      <BPMNotificationBellButton />
      <NavigationIconButton
        aria-label="登出"
        icon={LogoutIcon}
        onClick={(): void => {
          void logout();
        }}
        title="登出"
        type="button"
      />
    </NavigationFooter>,
  ];

  // The drawer closes on navigation, and when the viewport grows out of it.
  useEffect((): void => {
    setDrawerOpen(false);
  }, [router.pathname, isDrawerMode]);

  if (isDrawerMode) {
    return (
      <div className={styles.compactShell}>
        <header className={styles.topBar}>
          <img
            alt=""
            className={styles.logo}
            height={24}
            src="/rytass-logo.png"
            width={24}
          />
          <span className={styles.topBarTitle}>BPM Admin</span>
          <BPMNotificationBellButton />
          <Button
            aria-expanded={drawerOpen}
            aria-label="開啟選單"
            icon={MenuIcon}
            iconType="icon-only"
            onClick={(): void => setDrawerOpen(true)}
            type="button"
            variant="base-ghost"
          />
        </header>
        <Drawer
          headerTitle="BPM Admin"
          isBottomDisplay={false}
          onClose={(): void => setDrawerOpen(false)}
          open={drawerOpen}
          size="narrow"
        >
          {/* No onOptionClick: Navigation also calls it for the preset active
              option on mount, which would close the drawer as it opens. */}
          <div className={styles.drawerNavigation}>
            <Navigation collapsed={false} exactActivatedMatch>
              {navigationChildren}
            </Navigation>
          </div>
        </Drawer>
        <main className={styles.compactMain}>{children}</main>
      </div>
    );
  }

  return (
    <Layout className={styles.hostLayout}>
      <Navigation
        collapsed={navigation.collapsed}
        exactActivatedMatch
        onCollapseChange={navigation.setCollapsed}
      >
        {navigationChildren}
      </Navigation>
      <Layout.Main>{children}</Layout.Main>
    </Layout>
  );
}
