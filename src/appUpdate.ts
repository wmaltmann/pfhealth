const updateTimeout = 30_000

function waitForActivation(worker: ServiceWorker, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => finish('The update took too long to install. Try again.'), updateTimeout)

    function finish(error?: string) {
      window.clearTimeout(timer)
      worker.removeEventListener('statechange', checkState)
      signal.removeEventListener('abort', cancel)
      if (error) reject(new Error(error))
      else resolve()
    }

    function cancel() {
      finish('The update was canceled.')
    }

    function checkState() {
      if (worker.state === 'activated') finish()
      else if (worker.state === 'redundant') finish('The update could not be installed. Try again.')
    }

    worker.addEventListener('statechange', checkState)
    signal.addEventListener('abort', cancel)
    if (signal.aborted) cancel()
    else checkState()
  })
}

function waitForControl(worker: ServiceWorker, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => finish(false), updateTimeout)

    function finish(controlled: boolean) {
      window.clearTimeout(timer)
      navigator.serviceWorker.removeEventListener('controllerchange', checkController)
      signal.removeEventListener('abort', cancel)
      if (controlled) resolve()
      else reject(new Error('The update could not take control of the app. Try again.'))
    }

    function cancel() {
      finish(false)
    }

    function checkController() {
      if (navigator.serviceWorker.controller === worker) finish(true)
    }

    navigator.serviceWorker.addEventListener('controllerchange', checkController)
    signal.addEventListener('abort', cancel)
    if (signal.aborted) cancel()
    else checkController()
  })
}

async function updateRegistration(registration: ServiceWorkerRegistration, signal: AbortSignal) {
  let timer = 0
  let cancel = () => {}
  const interrupted = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error('The update took too long to check. Try again.')), updateTimeout)
    cancel = () => reject(new Error('The update was canceled.'))
    signal.addEventListener('abort', cancel)
    if (signal.aborted) cancel()
  })
  try {
    await Promise.race([registration.update(), interrupted])
  } finally {
    window.clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}

export async function checkForAppUpdates(signal: AbortSignal): Promise<'updated' | 'current'> {
  if (!window.isSecureContext || !('serviceWorker' in navigator)) {
    throw new Error('Updates require a trusted HTTPS connection and service worker support.')
  }

  const registration = await navigator.serviceWorker.getRegistration('/')
  if (!registration?.active) {
    throw new Error('The offline app is not ready yet. Open it online and try again.')
  }

  const networkRequest = new AbortController()
  const abortNetwork = () => networkRequest.abort()
  signal.addEventListener('abort', abortNetwork)
  if (signal.aborted) abortNetwork()
  const timer = window.setTimeout(abortNetwork, updateTimeout)
  let response: Response
  try {
    response = await fetch(registration.active.scriptURL, {
      cache: 'no-store', redirect: 'error', signal: networkRequest.signal,
    })
  } catch {
    throw new Error('Could not reach the app host. Connect to it and try again.')
  } finally {
    window.clearTimeout(timer)
    signal.removeEventListener('abort', abortNetwork)
  }
  if (!response.ok || !/(?:java|ecma)script/i.test(response.headers.get('content-type') ?? '')) {
    throw new Error('Could not reach the app host. Connect to it and try again.')
  }

  const previousActive = registration.active
  let foundWorker = registration.installing ?? registration.waiting
  function onUpdateFound() {
    foundWorker = registration?.installing ?? foundWorker
  }

  registration.addEventListener('updatefound', onUpdateFound)
  try {
    await updateRegistration(registration, signal)
    const worker = foundWorker ?? registration.installing ?? registration.waiting
    if (worker) {
      await waitForActivation(worker, signal)
      if (navigator.serviceWorker.controller && navigator.serviceWorker.controller !== worker) {
        await waitForControl(worker, signal)
      }
    }
    return worker || registration.active !== previousActive ? 'updated' : 'current'
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('The update ')) throw error
    throw new Error('Could not check for updates. Connect to the app host and try again.', { cause: error })
  } finally {
    registration.removeEventListener('updatefound', onUpdateFound)
  }
}
