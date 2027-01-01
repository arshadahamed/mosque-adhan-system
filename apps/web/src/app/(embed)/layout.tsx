export default function EmbedLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen w-full bg-transparent">{children}</div>;
}
