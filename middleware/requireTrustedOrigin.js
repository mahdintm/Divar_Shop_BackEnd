const isTrustedOrigin = (origin, allowedOrigins) =>
  typeof origin === "string" &&
  Array.isArray(allowedOrigins) &&
  allowedOrigins.includes(origin);

export const requireTrustedOrigin = (req, res, next) => {
  const origin = req.get("Origin");
  if (!isTrustedOrigin(origin, req.app.locals.corsOrigins)) {
    return res.sendStatus(403);
  }
  return next();
};
