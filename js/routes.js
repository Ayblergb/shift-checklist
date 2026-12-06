import Clients from './screens/clients.js';
import ClientForm from './screens/client-form.js';
import Overview from './screens/overview.js';
import TaskSheet from './screens/task-sheet.js';
import EditTasks from './screens/edit-tasks.js';
import TaskForm from './screens/task-form.js';
import CaseNote from './screens/case-note.js';
import History from './screens/history.js';
import Settings from './screens/settings.js';
import Archived from './screens/archived.js';
import Setup from './screens/setup.js';
import Reasons from './screens/reasons.js';
import Day from './screens/day.js';
import ClientDetails from './screens/client-details.js';

const routes = [
  { path: '/clients/', component: Clients },
  { path: '/add-client/', popup: { component: ClientForm, swipeToClose: false } },
  { path: '/client/:id/', component: Overview },
  { path: '/client/:id/setup/', component: Setup },
  { path: '/client/:id/details/', component: ClientDetails },
  { path: '/client/:id/edit/', component: EditTasks },
  { path: '/client/:id/reasons/', component: Reasons },
  { path: '/client/:id/history/', component: History },
  { path: '/client/:id/task/:taskId/', sheet: { component: TaskSheet, swipeToClose: true, push: false, backdrop: true, closeByBackdropClick: false } },
  { path: '/client/:id/task-form/', popup: { component: TaskForm, swipeToClose: false } },
  { path: '/note/:shiftId/', component: CaseNote },
  { path: '/day/:shiftId/', component: Day },
  { path: '/history/', component: History },
  { path: '/settings/', component: Settings },
  { path: '/settings/archived/', component: Archived },
];

export default routes;
