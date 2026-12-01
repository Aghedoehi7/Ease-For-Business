# Security configuration

## JWT signing key

Set `JWT_SECRET` in the server environment to a unique, random value of at least 32 characters. Generate one with:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Do not commit the value. Changing it invalidates existing login tokens.

## Admin access

Admin access is granted only to users whose database `role` is `admin`. New accounts default to `user`; deploy the Prisma migration, then promote a trusted existing account directly in the database:

```sh
npx prisma migrate deploy
```

```sql
UPDATE "User" SET "role" = 'admin' WHERE "email" = 'trusted-admin@example.com';
```

Do not grant admin access based only on an unverified email address.
