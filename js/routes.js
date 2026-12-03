import Clients from './screens/clients.js';
import ClientForm from './screens/client-form.js';
import Overview from './screens/overview.js';
import TodayList from './screens/today.js';
import TaskSheet from './screens/task-sheet.js';
import EditTasks from './screens/edit-tasks.js';
import TaskForm from './screens/task-form.js';
import CaseNote from './screens/case-note.js';
import History from './screens/history.js';
import SavedNote from './screens/saved-note.js';
import Settings from './screens/settings.js';
import Archived from './screens/archived.js';
import { todaysClientIds } from './screens/today.js';

const routes = [
  { path: '/clients/', component: Clients },
  { path: '/add-client/', popup: { component: ClientForm, swipeToClose: false } },
  { path: '/client/:id/', component: Overview },
  { path: '/client/:id/edit/', component: EditTasks },
  { path: '/client/:id/history/', component: History },
  { path: '/client/:id/task/:taskId/', sheet: { component: TaskSheet, swipeToClose: true, push: false, backdrop: true, closeByBackdropClick: false } },
  { path: '/client/:id/task-form/', popup: { component: TaskForm, swipeToClose: false } },
  { path: '/note/:shiftId/', component: CaseNote },
  { path: '/saved/:noteId/', component: SavedNote },
  {
    // Today's Shift tab: opens the client with a shift today, a short list if there
    // are several, or "No shift today" (rule R02.9).
    path: '/today/',
    async({ resolve }) {
      const ids = todaysClientIds();
      if (ids.length === 1) resolve({ component: Overview }, { props: { clientId: ids[0], isRoot: true } });
      else resolve({ component: TodayList });
    },
  },
  { path: '/settings/', component: Settings },
  { path: '/settings/archived/', component: Archived },
];

export default routes;
