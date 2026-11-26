import System from 'system';
import { Shell } from './app.js';

const code = new Shell().run([System.programInvocationName, ...System.programArgs]);
System.exit(code);
