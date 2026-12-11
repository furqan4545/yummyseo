import { BookOpenTextIcon, PuzzlePieceIcon } from "@phosphor-icons/react";
import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/client/components/ui/sidebar";

const rowClass =
  "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground";

/**
 * The sidebar's rows for the free YummySEO plugin for Claude and the blog.
 * Both were yummyseo.com before the app took its home page; they are static
 * pages now (src/public/plugin.html, src/public/blog.html), so plain links.
 */
export function PluginLink() {
  return (
    <>
      <SidebarMenuItem>
        <SidebarMenuButton render={<a href="/plugin" />} className={rowClass}>
          <PuzzlePieceIcon className="size-4" aria-hidden />
          <span>Plugin</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
      <SidebarMenuItem>
        <SidebarMenuButton render={<a href="/blog" />} className={rowClass}>
          <BookOpenTextIcon className="size-4" aria-hidden />
          <span>Blog</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </>
  );
}
