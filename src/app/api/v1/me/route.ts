import { apiJson, requireApiUser } from "@/lib/api/auth";
import { getStore } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authRes = await requireApiUser(request);
  if ("response" in authRes) return authRes.response;
  const { user } = authRes;

  const store = getStore();
  const [organizations, allPrograms] = await Promise.all([
    store.listUserOrganizations(user.id),
    store.listPrograms(),
  ]);

  const myPrograms = (
    await Promise.all(
      allPrograms.map(async (p) => {
        const role = await store.getRole(p.id, user.id);
        if (!role && p.ownerId !== user.id) return null;
        return {
          id: p.id,
          slug: p.slug,
          title: p.title,
          visibility: p.visibility,
          version: p.version,
          role: role ?? "proprietaire",
        };
      }),
    )
  ).filter(Boolean);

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
