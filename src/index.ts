// The entry point Forge loads for the backend.
// Each manifest function points at one export below.
export { handler } from './resolvers';
export { listClashesAction } from './actions';
export { onChange, onLifecycle } from './triggers';
export { readItem, runMigration } from './consumer';
