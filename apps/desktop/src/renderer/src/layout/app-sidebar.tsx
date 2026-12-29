import { Link, useLocation } from "@tanstack/react-router";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@packages/ui/components/sidebar";
import { useNavGroups, type NavItem } from "./nav-items";

interface NavLinkProps {
  item: NavItem;
}

const NavLink = ({ item }: NavLinkProps) => {
  const isActive = useLocation({
    select: ({ pathname }) => pathname === item.path || pathname.startsWith(`${item.path}/`),
  });
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={isActive} tooltip={item.title}>
        <Link to={item.path}>
          <item.icon />
          <span>{item.title}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
};

export const AppSidebar = () => {
  const groups = useNavGroups();
  return (
    <Sidebar
      className="top-(--titlebar-height) h-(--content-height) pt-0"
      collapsible="icon"
      variant="inset"
    >
      <SidebarContent>
        {groups.map(({ items, title }) => (
          <SidebarGroup key={title}>
            <SidebarGroupLabel>{title}</SidebarGroupLabel>
            <SidebarMenu className="gap-1.5">
              {items.map((item) => (
                <NavLink item={item} key={item.path} />
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
    </Sidebar>
  );
};
