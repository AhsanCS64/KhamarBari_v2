import React from 'react'
import {createRoot} from 'react-dom/client'
import {MemoryRouter} from 'react-router-dom'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {useAuthStore} from './src/store/authStore'
import i18n from './src/i18n'
import './src/styles/globals.css'
import './src/styles/refinement.css'
import './src/styles/workspace-pages.css'
import './src/components/layout/app/AppLayout.css'
import DeliveriesPage from './src/pages/app/DeliveriesPage'
useAuthStore.setState({user: {id:'ui-test'}})
const client=new QueryClient({defaultOptions:{queries:{staleTime:Infinity}}})
client.setQueryData(['deliveries','ui-test','all'],{orders:[],branches:[]})
const mobile=location.search.includes('mobile')
i18n.changeLanguage(mobile?'bn':'en')
createRoot(document.getElementById('root')).render(<React.StrictMode><QueryClientProvider client={client}><MemoryRouter><div className="farm-workspace" style={{display:'block',width:mobile?375:1100}}><main className="workspace-main"><DeliveriesPage/></main></div></MemoryRouter></QueryClientProvider></React.StrictMode>)
