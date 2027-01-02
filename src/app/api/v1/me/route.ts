import { apiJson, requireApiUser } from "@/lib/api/auth";
import { getStore } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;
  const { user } = authRes;

  const store = getStore();
  const [organizations, myPrograms] = await Promise.all([
    store.listUserOrganizations(user.id),
    store.listUserProgramSummaries(user.id),
  ]);

  return apiJson({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      badge: user.badge,
      verified: user.verified,
    },
    organizations,
    programs: myPrograms,
  });
}
