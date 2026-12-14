import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '../src/context/AuthProvider'
import { FavoritesProvider } from '../src/context/FavoritesProvider'

// Renders `element` at `path` inside a router + AuthProvider. Extra routes let tests check redirects.
export function renderAt(element, { path = '/', route = path, extraRoutes = null } = {}) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>
        <FavoritesProvider>
          <Routes>
            <Route path={path} element={element} />
            {extraRoutes}
          </Routes>
        </FavoritesProvider>
      </AuthProvider>
    </MemoryRouter>
  )
}

// Pretend a user is logged in (saved login + the server confirming it)
export function loginAs(api, user, tokenKey = 'mtg_token') {
  localStorage.setItem(tokenKey, 'tok')
  localStorage.setItem('mtg_user', JSON.stringify(user))
  api.auth.me.mockResolvedValue(user)
}
