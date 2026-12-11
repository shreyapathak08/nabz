import { Compass } from 'lucide-react'
import { Link, Route, Routes } from 'react-router-dom'
import { Button, EmptyState } from './components/ui'
import PatientLayout from './layouts/PatientLayout'
import StaffLayout from './layouts/StaffLayout'
import { RequireStaff } from './lib/auth'
import Book from './pages/patient/Book'
import Confirmation from './pages/patient/Confirmation'
import Home from './pages/patient/Home'
import MyBooking from './pages/patient/MyBooking'
import Login from './pages/staff/Login'
import { PatientDetailPage } from './pages/staff/PatientDetail'
import Queue from './pages/staff/Queue'

export default function App() {
  return (
    <Routes>
      <Route element={<PatientLayout />}>
        <Route index element={<Home />} />
        <Route path="book" element={<Book />} />
        <Route path="booking/:code" element={<Confirmation />} />
        <Route path="my-booking" element={<MyBooking />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="staff/login" element={<Login />} />
      <Route
        path="staff"
        element={
          <RequireStaff>
            <StaffLayout />
          </RequireStaff>
        }
      >
        <Route index element={<Queue />} />
        <Route path="appointments/:id" element={<PatientDetailPage />} />
      </Route>
    </Routes>
  )
}

function NotFound() {
  return (
    <EmptyState
      icon={<Compass />}
      title="This page doesn’t exist"
      action={
        <Link to="/">
          <Button>Go home</Button>
        </Link>
      }
    />
  )
}
