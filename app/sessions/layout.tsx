import { QueryProvider } from "@/components/query-provider";

export default function SessionsLayout({ children }: LayoutProps<"/sessions">) {
  return <QueryProvider>{children}</QueryProvider>;
}
