import { StrictMode } from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../context/AuthProvider'
import { FavoritesProvider } from '../../context/FavoritesProvider'
import Layout from './Layout'

describe('Layout', () => {
  it('does not return the scroll result as an effect cleanup', () => {
    vi.spyOn(window, 'scrollTo').mockReturnValue(Promise.resolve())

    render(
      <StrictMode>
        <MemoryRouter>
          <AuthProvider>
            <FavoritesProvider>
              <Routes>
                <Route element={<Layout />}>
                  <Route index element={<p>Home content</p>} />
                </Route>
              </Routes>
            </FavoritesProvider>
          </AuthProvider>
        </MemoryRouter>
      </StrictMode>
    )

    expect(screen.getByText('Home content')).toBeInTheDocument()
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
  })
})
