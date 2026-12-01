import { NextResponse } from "next/server";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { isJwtSecretConfigured, verifyPassword, signToken } from "@/lib/auth";

export async function POST(req: Request) {
  if (!isJwtSecretConfigured()) {
    console.error("Authentication unavailable: configure JWT_SECRET with at least 32 characters.");
    return NextResponse.json(
      { error: "Authentication is temporarily unavailable. Please try again later." },
      { status: 503 }
    );
  }

  if (!isDatabaseConfigured()) {
    console.error("Authentication unavailable: DATABASE_URL is not configured.");
    return NextResponse.json(
      { error: "Authentication is temporarily unavailable. Please try again later." },
      { status: 503 }
    );
  }

  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password required" },
        { status: 400 }
      );
    }

    // 1. Find user
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    // 2. Verify password
    const isValid = await verifyPassword(password, user.password);

    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    // 3. Create JWT
    const token = await signToken({
      userId: user.id,
      email: user.email,
    });

    const response = NextResponse.json({
      message: "Login successful",
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        businessName: user.businessName,
      },
    });

    response.cookies.set({
      name: 'auth-token',
      value: token,
      path: '/',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;

  } catch (err) {
    console.error("LOGIN_ERROR:", err);

    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}