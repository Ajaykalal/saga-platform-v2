'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { ShieldCheck, Lock, Phone, Eye, EyeOff, ArrowRight, Store } from 'lucide-react'
import { useAuth } from '@/lib/context/AuthContext'
import type { UserRole } from '@/lib/supabase/types'

interface PortalAuthGateProps {
  allowedRoles: UserRole[]
  portalTitle: string
  portalSubtitle: string
  children: React.ReactNode
}

export default function PortalAuthGate({
  allowedRoles,
  portalTitle,
  portalSubtitle,
  children,
}: PortalAuthGateProps) {
  const { user, loginWithPhonePin, loginWithEmail, logout } = useAuth()
  const [hasMounted, setHasMounted] = useState(false)
  const [mode, setMode] = useState<'pin' | 'email'>('pin')
  const [phone, setPhone] = useState('')
  const [pin, setPin] = useState('')
  const [showPin, setShowPin] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    setHasMounted(true)
  }, [])

  // Avoid SSR hydration mismatch (#418) cleanly before localStorage restores auth session
  if (!hasMounted) {
    return (
      <div className="min-h-screen bg-[#F9FAFB] flex items-center justify-center p-6">
        <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 animate-pulse">
          <Store className="w-5 h-5" />
        </div>
      </div>
    )
  }

  const isAuthorized = Boolean(user && allowedRoles.includes(user.role))

  if (isAuthorized) {
    return <>{children}</>
  }

  const handlePinSignIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    setIsSubmitting(true)
    const res = await loginWithPhonePin(phone, pin, { skipRedirect: true })
    setIsSubmitting(false)
    if (!res.success) {
      setErrorMsg(res.message || 'Invalid mobile number or PIN.')
    }
  }

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')
    if (!email.trim().includes('@')) {
      setErrorMsg('Please enter your partner email address.')
      return
    }
    if (password.trim().length < 4) {
      setErrorMsg('Please enter your password (at least 4 characters).')
      return
    }
    setIsSubmitting(true)
    const ok = await loginWithEmail(email.trim(), password)
    setIsSubmitting(false)
    if (!ok) {
      setErrorMsg('Invalid partner email or password.')
    }
  }

  return (
    <div className="min-h-screen bg-[#F9FAFB] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-sm space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 block">
              Partner Access Required
            </span>
            <h1 className="text-lg font-bold text-slate-900 leading-tight truncate">
              {portalTitle}
            </h1>
            <p className="text-xs text-slate-500 truncate">{portalSubtitle}</p>
          </div>
        </div>

        {user && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-900 flex items-center justify-between gap-2">
            <span className="min-w-0">
              Signed in as <strong>{user.full_name}</strong> ({user.role}). Staff permission is required here.
            </span>
            <button
              type="button"
              onClick={logout}
              className="px-3 py-2 min-h-[40px] rounded-xl bg-white border border-amber-300 text-amber-900 font-bold shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-2xl text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setMode('pin')
              setErrorMsg('')
            }}
            className={`min-h-[40px] rounded-xl transition-all cursor-pointer ${
              mode === 'pin' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            Mobile &amp; PIN
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('email')
              setErrorMsg('')
            }}
            className={`min-h-[40px] rounded-xl transition-all cursor-pointer ${
              mode === 'email' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            Partner Email
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700">
            {errorMsg}
          </div>
        )}

        {mode === 'pin' ? (
          <form onSubmit={handlePinSignIn} className="space-y-3.5">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Partner Mobile Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10-digit registered partner number"
                  className="w-full h-11 pl-10 pr-4 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                4-Digit Security PIN
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={4}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="Enter 4-digit PIN"
                  className="w-full h-11 pl-10 pr-12 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 tracking-widest focus:outline-none focus:border-emerald-500 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((p) => !p)}
                  aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                  className="w-10 h-10 absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>{isSubmitting ? 'Verifying...' : 'Sign In to Portal'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleEmailSignIn} className="space-y-3.5">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Registered Partner Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@foodlo.in"
                className="w-full h-11 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full h-11 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>{isSubmitting ? 'Signing In...' : 'Continue with Email'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
          <Link href="/" className="text-emerald-700 font-bold hover:underline min-h-[40px] flex items-center">
            ← Back to Customer App
          </Link>
          <Link href="/login?partner=1" className="text-slate-500 font-medium hover:text-slate-800 min-h-[40px] flex items-center">
            Partner Sign-In
          </Link>
        </div>
      </div>
    </div>
  )
}
