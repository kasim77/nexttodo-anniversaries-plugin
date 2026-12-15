/**
 * Lets the tests import the sources as they are written, extensionless, the way the bundler reads
 * them: `./lunar` resolves to `./lunar.ts`.
 */
export async function resolve(specifier, context, next) {
  if (specifier.startsWith(".") && !/\.[cm]?[jt]sx?$/.test(specifier)) {
    try {
      return await next(`${specifier}.ts`, context);
    } catch {
      // Not a TypeScript module after all: let the default resolver say what it thinks.
    }
  }
  return next(specifier, context);
}
