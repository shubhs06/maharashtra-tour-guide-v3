// Where each kind of user lands after logging in or signing up (unless they were sent to log in from somewhere)
export const homeFor = (user) => (user?.role === 'guide' ? '/guide' : user?.role === 'admin' ? '/admin' : '/')
