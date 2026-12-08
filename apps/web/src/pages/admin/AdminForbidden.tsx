import { Link } from "react-router-dom";
import { Card } from "../../components/ui";
import { ShieldIcon } from "../../components/icons";

export function AdminForbidden() {
  return (
    <div className="mx-auto flex min-h-screen max-w-lg items-center px-4 py-16">
      <Card className="w-full p-6">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
          <ShieldIcon size={20} />
        </div>
        <h1 className="mt-4 text-xl font-semibold text-ink-950">Admins only</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-500">
          Your account does not have platform administrator access. Shop owners
          and staff manage their shop from the dashboard.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            to="/dashboard/today"
            className="inline-flex h-10 items-center rounded-lg bg-ink-950 px-4 text-sm font-semibold text-paper transition hover:bg-ink-800"
          >
            Go to shop dashboard
          </Link>
          <Link
            to="/"
            className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium text-ink-600 transition hover:bg-ink-100 hover:text-ink-950"
          >
            Home
          </Link>
        </div>
      </Card>
    </div>
  );
}
