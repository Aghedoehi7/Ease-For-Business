import { cookies } from "next/headers";
import { verifyToken } from "./auth";
import { prisma } from "./prisma";

export async function getCurrentUser() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("auth-token")?.value;

    if (!token) return null;

    const user = await verifyToken(token);
    const existingUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, email: true, role: true },
    });
    if (!existingUser) return null;

    return { userId: existingUser.id, email: existingUser.email, role: existingUser.role };
  } catch (err) {
    return null;
  }
}