import { logIn, logOut } from "@/lib/access";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  return logIn(request, typeof body?.password === "string" ? body.password.trim() : "");
}

export async function DELETE(request: Request) {
  return logOut(request);
}
