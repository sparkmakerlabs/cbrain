import { Header } from '@/components/Header';
import { requireUserForPage } from '@/lib/auth-page';

// Every page in this group needs a session. No middleware: the check runs here, on the Node runtime.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const analyst = await requireUserForPage();
  return (
    <>
      <Header analyst={analyst} />
      <main className="flex flex-1 flex-col">{children}</main>
    </>
  );
}
