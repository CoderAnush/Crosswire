// The entry point Forge loads for the backend.
// Manifest function "resolver" points at handler below, so every module that uses
// resolvers goes through this one file.
export { handler } from './resolvers';
