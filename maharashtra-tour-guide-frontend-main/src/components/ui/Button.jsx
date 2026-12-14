import { Link } from 'react-router-dom'
import { buttonClasses } from './buttonStyles'
import { Spinner } from './Spinner'

export function Button({ variant, size, className, loading = false, disabled, children, type = 'button', ...rest }) {
  return (
    <button type={type} disabled={disabled || loading} className={buttonClasses({ variant, size, className })} {...rest}>
      {loading && <Spinner small />}
      {children}
    </button>
  )
}

export function ButtonLink({ variant, size, className, to, children, ...rest }) {
  return (
    <Link to={to} className={buttonClasses({ variant, size, className })} {...rest}>
      {children}
    </Link>
  )
}
