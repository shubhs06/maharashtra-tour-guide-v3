import { screen, waitFor, render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api, TOKEN_KEY } from '../lib/api'
import { renderAt } from '../../tests/render'
import { httpError } from '../../tests/fixtures'
import { AuthProvider } from './AuthProvider'
import { useAuth } from './useAuth'
import ProtectedRoute from '../components/ProtectedRoute'
import Navbar from '../components/layout/Navbar'

import { resetApi } from '../../tests/apiMock.js'
vi.mock('../lib/api', async () => (await import('../../tests/apiMock.js')).apiModule())

function Probe() {
  const { user, status, login, logout } = useAuth()
  return (
    <div>
      <p data-testid="state">{status}:{user ? `${user.name}/${user.role}` : 'anonymous'}</p>
      <button onClick={() => login('t@t.com', 'pw')}>do-login</button>
      <button onClick={logout}>do-logout</button>
    </div>
  )
}

const saved = (user = { id: 'u1', name: 'Tina', email: 't@t.com', role: 'tourist' }) => {
  localStorage.setItem(TOKEN_KEY, 'tok')
  localStorage.setItem('mtg_user', JSON.stringify(user))
}

beforeEach(() => resetApi(api))

describe('AuthProvider', () => {
  it('starts anonymous and does not call the server when nothing is saved', () => {
    renderAt(<Probe />)
    expect(screen.getByTestId('state')).toHaveTextContent('ready:anonymous')
    expect(api.auth.me).not.toHaveBeenCalled()
  })

  it('login stores the token and user; logout removes both', async () => {
    api.auth.login.mockResolvedValue({ token: 'abc', user: { id: 'u1', name: 'Tina', email: 't@t.com', role: 'tourist' } })
    renderAt(<Probe />)
    await userEvent.click(screen.getByText('do-login'))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('ready:Tina/tourist'))
    expect(api.auth.login).toHaveBeenCalledWith({ email: 't@t.com', password: 'pw' })
    expect(localStorage.getItem(TOKEN_KEY)).toBe('abc')
    await userEvent.click(screen.getByText('do-logout'))
    expect(screen.getByTestId('state')).toHaveTextContent('ready:anonymous')
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
    expect(localStorage.getItem('mtg_user')).toBeNull()
  })

  it('a saved login is re-checked with the server; fresh data (e.g. a changed role) replaces the saved copy', async () => {
    saved()
    api.auth.me.mockResolvedValue({ _id: 'u1', name: 'Tina', email: 't@t.com', role: 'guide' })
    renderAt(<Probe />)
    expect(screen.getByTestId('state')).toHaveTextContent('loading:Tina/tourist')
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('ready:Tina/guide'))
    expect(JSON.parse(localStorage.getItem('mtg_user')).role).toBe('guide')
  })

  it('an expired/deactivated login (401) is cleared', async () => {
    saved()
    api.auth.me.mockRejectedValue(httpError(401, 'Invalid or expired token'))
    renderAt(<Probe />)
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('ready:anonymous'))
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('if the server is just unreachable, the saved login is kept', async () => {
    saved()
    api.auth.me.mockRejectedValue({ code: 'ERR_NETWORK', request: {} })
    renderAt(<Probe />)
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('ready:Tina/tourist'))
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok')
  })

  it('the API client "auth:expired" event logs the user out', async () => {
    saved()
    api.auth.me.mockResolvedValue({ id: 'u1', name: 'Tina', email: 't@t.com', role: 'tourist' })
    renderAt(<Probe />)
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('ready:Tina/tourist'))
    window.dispatchEvent(new Event('auth:expired'))
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('ready:anonymous'))
  })

  it('corrupt saved user data does not crash the app', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok')
    localStorage.setItem('mtg_user', '{not json')
    api.auth.me.mockResolvedValue({ id: 'u1', name: 'Tina', email: 't@t.com', role: 'tourist' })
    renderAt(<Probe />)
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('ready:Tina/tourist'))
  })
})

function guarded(roles) {
  return render(
    <MemoryRouter initialEntries={['/secret?tab=1']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<p>login page</p>} />
          <Route element={<ProtectedRoute roles={roles} />}>
            <Route path="/secret" element={<p>secret content</p>} />
          </Route>
          <Route path="/" element={<p>home</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  )
}

describe('ProtectedRoute', () => {
  it('sends anonymous visitors to the login page', () => {
    guarded(['guide'])
    expect(screen.getByText('login page')).toBeInTheDocument()
    expect(screen.queryByText('secret content')).not.toBeInTheDocument()
  })

  it('shows the content to the right role', async () => {
    saved({ id: 'u1', name: 'Gita', email: 'g@t.com', role: 'guide' })
    api.auth.me.mockResolvedValue({ id: 'u1', name: 'Gita', email: 'g@t.com', role: 'guide' })
    guarded(['guide'])
    expect(await screen.findByText('secret content')).toBeInTheDocument()
  })

  it('tells the wrong role they are not allowed, without showing the content', async () => {
    saved()
    api.auth.me.mockResolvedValue({ id: 'u1', name: 'Tina', email: 't@t.com', role: 'tourist' })
    guarded(['guide', 'admin'])
    expect(await screen.findByText(/don't have access/i)).toBeInTheDocument()
    expect(screen.queryByText('secret content')).not.toBeInTheDocument()
  })

  it('shows a spinner (not the content, not a redirect) while a saved login is being checked', () => {
    saved()
    api.auth.me.mockReturnValue(new Promise(() => {}))
    guarded(['tourist'])
    expect(screen.getByRole('status')).toHaveTextContent(/checking your login/i)
    expect(screen.queryByText('login page')).not.toBeInTheDocument()
    expect(screen.queryByText('secret content')).not.toBeInTheDocument()
  })

  it('a role-less guard only requires being logged in', async () => {
    saved()
    api.auth.me.mockResolvedValue({ id: 'u1', name: 'Tina', email: 't@t.com', role: 'tourist' })
    guarded(undefined)
    expect(await screen.findByText('secret content')).toBeInTheDocument()
  })
})

describe('Navbar', () => {
  const nav = () => renderAt(<><Navbar /><p>page</p></>)

  it('anonymous: shows public links and Log in / Sign up', () => {
    nav()
    expect(screen.getByRole('link', { name: 'Destinations' })).toHaveAttribute('href', '/destinations')
    expect(screen.getByRole('link', { name: 'Guides' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Itineraries' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign up' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
  })

  it('logged in: shows the name and role, and Log out works', async () => {
    saved({ id: 'u1', name: 'Gita', email: 'g@t.com', role: 'guide' })
    api.auth.me.mockResolvedValue({ id: 'u1', name: 'Gita', email: 'g@t.com', role: 'guide' })
    nav()
    expect(await screen.findByText('Gita')).toBeInTheDocument()
    expect(screen.getByText('guide')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('the mobile menu button toggles and is labelled for screen readers', async () => {
    nav()
    const btn = screen.getByRole('button', { name: 'Menu' })
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(btn)
    expect(btn).toHaveAttribute('aria-expanded', 'true')
  })
})
