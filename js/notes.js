// Shift actions. Swipe and Finish Shift arrive in steps 4 and 6.
import { toast } from './ui.js';
export const swipeDone = () => toast('Recording arrives in step 4');
export const finishShift = () => toast('Case notes arrive in step 6');
export const reopenShift = () => {};
export const startAnotherShift = () => {};
