from pathlib import Path
import shutil, sys
root=Path.cwd()
app=root/'frontend/src/App.tsx'
calendar=root/'frontend/src/pages/AdminCalendarPage.tsx'
backend_app=root/'backend/src/app.ts'
for path in [app,calendar,backend_app]:
    if not path.exists():
        raise SystemExit(f'Missing expected project file: {path}')

# App: import and render user conflict page, without touching admin flow.
s=app.read_text(encoding='utf-8')
import_line='import { ConflictRequestsPage } from "./pages/ConflictRequestsPage";'
if import_line not in s:
    anchor='import { CalendarConfigurationPage } from "./pages/CalendarConfigurationPage";'
    s=s.replace(anchor, anchor+'\n'+import_line)
old='''        <UserWorkspacePage
          user={user}
          page={activeUserPage}
          onNavigate={setActiveUserPage}
          onChangePassword={() => setChangingPassword(true)}
        />'''
new='''        {activeUserPage === "conflicts" ? (
          <ConflictRequestsPage user={user} />
        ) : (
          <UserWorkspacePage
            user={user}
            page={activeUserPage}
            onNavigate={setActiveUserPage}
            onChangePassword={() => setChangingPassword(true)}
          />
        )}'''
if old in s:
    s=s.replace(old,new,1)
elif 'activeUserPage === "conflicts"' not in s:
    raise SystemExit('Unable to locate the UserWorkspacePage block in frontend/src/App.tsx')
app.write_text(s,encoding='utf-8')

# Backend app: mount status endpoint without disturbing existing conflict router.
s=backend_app.read_text(encoding='utf-8')
imp='import { conflictRequestStatusRouter } from "./routes/conflict-request-status.routes.js";'
if imp not in s:
    marker='import { calendarConfigurationRouter } from "./routes/calendar-configuration.routes.js";'
    if marker not in s: raise SystemExit('Unable to locate calendar configuration import in backend/src/app.ts')
    s=s.replace(marker,marker+'\n'+imp)
if 'app.use(conflictRequestStatusRouter);' not in s:
    marker='app.use("/api/user", userWorkspaceRouter);'
    if marker not in s: raise SystemExit('Unable to locate userWorkspaceRouter mount in backend/src/app.ts')
    s=s.replace(marker,'app.use(conflictRequestStatusRouter);\n'+marker)
backend_app.write_text(s,encoding='utf-8')

# Calendar: import status-aware button and replace the old always-enabled request button.
s=calendar.read_text(encoding='utf-8')
imp='import { ConflictRequestAvailability } from "../components/ConflictRequestAvailability";'
if imp not in s:
    first=s.find('\n')
    s=s[:first+1]+imp+'\n'+s[first+1:]
old='''<button type="button" onClick={() => void openConflictRequest()} className="mt-4 w-full rounded-lg bg-amber-600 px-4 py-3 font-bold text-white hover:bg-amber-700">
                    Request occupied time
                  </button>'''
new='''<ConflictRequestAvailability
                    bookingId={selected.bookingId}
                    onRequest={() => void openConflictRequest()}
                  />'''
if old in s:
    s=s.replace(old,new,1)
elif 'ConflictRequestAvailability' not in s[s.find('export function AdminCalendarPage'):]:
    raise SystemExit('Unable to locate the existing Request occupied time button in AdminCalendarPage.tsx. Apply the previous conflict feature first.')
calendar.write_text(s,encoding='utf-8')
print('Conflict Request user navigation, Sent/Received tabs, and duplicate-request UI installed successfully.')
