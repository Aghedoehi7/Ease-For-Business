import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { hashPassword, isJwtSecretConfigured, requireAuth, signToken, verifyPassword } from '@/lib/auth';
import { isDatabaseConfigured, prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

function setAuthCookie(response: NextResponse, token: string) {
  response.cookies.set({
    name: 'auth-token',
    value: token,
    path: '/',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function GET(req: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Authentication is unavailable.' }, { status: 503 });
  }

  try {
    const auth = await requireAuth(req);
    const user = await prisma.user.findUnique({
      where: { id: auth.id },
      select: { id: true, email: true, name: true, businessName: true },
    });

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    return NextResponse.json({ user });
  } catch (error) {
    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Profile lookup error:', error);
    return NextResponse.json({ error: 'Unable to load your profile.' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  if (!isJwtSecretConfigured()) {
    console.error('Profile updates unavailable: configure JWT_SECRET with at least 32 characters.');
    return NextResponse.json({ error: 'Profile updates are temporarily unavailable.' }, { status: 503 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Profile updates are unavailable.' }, { status: 503 });
  }

  try {
    const auth = await requireAuth(req);
    const body: unknown = await req.json();

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid profile information.' }, { status: 400 });
    }

    const input = body as Record<string, unknown>;
    const currentPassword = input.currentPassword;
    if (typeof currentPassword !== 'string' || !currentPassword) {
      return NextResponse.json({ error: 'Enter your current password to save changes.' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { id: auth.id } });
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!(await verifyPassword(currentPassword, user.password))) {
      return NextResponse.json({ error: 'Your current password is incorrect.' }, { status: 400 });
    }

    const data: {
      name?: string;
      email?: string;
      businessName?: string;
      password?: string;
    } = {};

    if (input.name !== undefined) {
      if (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 100) {
        return NextResponse.json({ error: 'Enter a name of 1 to 100 characters.' }, { status: 400 });
      }
      data.name = input.name.trim();
    }

    if (input.businessName !== undefined) {
      if (
        typeof input.businessName !== 'string' ||
        !input.businessName.trim() ||
        input.businessName.trim().length > 150
      ) {
        return NextResponse.json({ error: 'Enter a business name of 1 to 150 characters.' }, { status: 400 });
      }
      data.businessName = input.businessName.trim();
    }

    if (input.email !== undefined) {
      if (typeof input.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
        return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
      }
      data.email = input.email.trim().toLowerCase();
    }

    if (input.newPassword !== undefined && input.newPassword !== '') {
      if (typeof input.newPassword !== 'string' || input.newPassword.length < 8) {
        return NextResponse.json({ error: 'Your new password must be at least 8 characters.' }, { status: 400 });
      }
      data.password = await hashPassword(input.newPassword);
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'Change at least one profile field.' }, { status: 400 });
    }

    const updatedUser = await prisma.user.update({
      where: { id: auth.id },
      data,
      select: { id: true, email: true, name: true, businessName: true },
    });
    const token = await signToken({ userId: updatedUser.id, email: updatedUser.email });
    const response = NextResponse.json({ user: updatedUser, token });
    setAuthCookie(response, token);
    return response;
  } catch (error) {
    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'An account with that email already exists.' }, { status: 409 });
    }
    console.error('Profile update error:', error);
    return NextResponse.json({ error: 'Unable to update your profile.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Account deletion is unavailable.' }, { status: 503 });
  }

  try {
    const auth = await requireAuth(req);
    const body: unknown = await req.json();
    const currentPassword =
      body && typeof body === 'object'
        ? (body as Record<string, unknown>).currentPassword
        : undefined;

    if (typeof currentPassword !== 'string' || !currentPassword) {
      return NextResponse.json({ error: 'Enter your password to delete your account.' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: auth.id },
      select: { id: true, password: true },
    });
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!(await verifyPassword(currentPassword, user.password))) {
      return NextResponse.json({ error: 'Your password is incorrect.' }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.chatMessage.deleteMany({ where: { userId: user.id } });
      await tx.expense.deleteMany({ where: { userId: user.id } });
      await tx.transaction.deleteMany({ where: { userId: user.id } });
      await tx.product.deleteMany({ where: { userId: user.id } });
      await tx.session.deleteMany({ where: { userId: user.id } });
      await tx.user.delete({ where: { id: user.id } });
    });

    const response = NextResponse.json({ message: 'Account deleted.' });
    response.cookies.set({
      name: 'auth-token',
      value: '',
      path: '/',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 0,
    });
    return response;
  } catch (error) {
    if (error instanceof Error && error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('Account deletion error:', error);
    return NextResponse.json({ error: 'Unable to delete your account.' }, { status: 500 });
  }
}
