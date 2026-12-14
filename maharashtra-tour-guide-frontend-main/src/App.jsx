import { Route, Routes } from 'react-router-dom'
import { SpeedInsights } from '@vercel/speed-insights/react'
import ProtectedRoute from './components/ProtectedRoute'
import Layout from './components/layout/Layout'
import Home from './pages/Home'
import Destinations from './pages/Destinations'
import DestinationDetail from './pages/DestinationDetail'
import Guides from './pages/Guides'
import GuideDetail from './pages/GuideDetail'
import Itineraries from './pages/Itineraries'
import ItineraryDetail from './pages/ItineraryDetail'
import Login from './pages/Login'
import Register from './pages/Register'
import NotFound from './pages/NotFound'
import MyBookings from './pages/MyBookings'
import Favorites from './pages/Favorites'
import GuideDashboard from './pages/guide/GuideDashboard'
import GuideRequests from './pages/guide/GuideRequests'
import GuideProfile from './pages/guide/GuideProfile'
import GuideItineraries from './pages/guide/GuideItineraries'
import ItineraryEditor from './pages/guide/ItineraryEditor'
import AdminLayout from './pages/admin/AdminLayout'
import AdminDashboard from './pages/admin/AdminDashboard'
import AdminUsers from './pages/admin/AdminUsers'
import AdminDestinations from './pages/admin/AdminDestinations'
import DestinationEditor from './pages/admin/DestinationEditor'
import AdminItineraries from './pages/admin/AdminItineraries'
import AdminReviews from './pages/admin/AdminReviews'
import AdminBookings from './pages/admin/AdminBookings'
import AdminReports from './pages/admin/AdminReports'
import AdminAI from './pages/admin/AdminAI'

// Routes that need a login are wrapped like this as their screens are added:
//   <Route element={<ProtectedRoute roles={['tourist']} />}> ... </Route>
export default function App() {
  return (
    <>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="destinations" element={<Destinations />} />
          <Route path="destinations/:slug" element={<DestinationDetail />} />
          <Route path="guides" element={<Guides />} />
          <Route path="guides/:id" element={<GuideDetail />} />
          <Route path="itineraries" element={<Itineraries />} />
          <Route path="itineraries/:id" element={<ItineraryDetail />} />
          <Route element={<ProtectedRoute roles={['tourist']} />}>
            <Route path="my-bookings" element={<MyBookings />} />
            <Route path="favorites" element={<Favorites />} />
          </Route>
          <Route element={<ProtectedRoute roles={['guide']} />}>
            <Route path="guide" element={<GuideDashboard />} />
            <Route path="guide/requests" element={<GuideRequests />} />
            <Route path="guide/profile" element={<GuideProfile />} />
            <Route path="guide/itineraries" element={<GuideItineraries />} />
            <Route path="guide/itineraries/new" element={<ItineraryEditor />} />
            <Route path="guide/itineraries/:id/edit" element={<ItineraryEditor />} />
          </Route>
          <Route element={<ProtectedRoute roles={['admin']} />}>
            <Route path="admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboard />} />
              <Route path="reports" element={<AdminReports />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="destinations" element={<AdminDestinations />} />
              <Route path="destinations/new" element={<DestinationEditor />} />
              <Route path="destinations/:id/edit" element={<DestinationEditor />} />
              <Route path="itineraries" element={<AdminItineraries />} />
              <Route path="reviews" element={<AdminReviews />} />
              <Route path="bookings" element={<AdminBookings />} />
              <Route path="ai" element={<AdminAI />} />
            </Route>
          </Route>
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      <SpeedInsights />
    </>
  )
}
