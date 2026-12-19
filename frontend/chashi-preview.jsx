import React from 'react'
import {createRoot} from 'react-dom/client'
import {MemoryRouter} from 'react-router-dom'
import ChatPanel from './src/components/chatbot/ChatPanel'
import {useAuthStore} from './src/store/authStore'
import './src/i18n'
import './src/styles/globals.css'
import './src/styles/refinement.css'
import './src/components/chatbot/chat.css'
const narrow = location.search.includes('mobile')
useAuthStore.setState({user:{role:'owner',permissions:['overview','production','animals','sales','expenses','inventory']}, farm:{id:'test'}})
window.fetch=async (_,options)=>{
 const {species,compareTo,sections,period}=JSON.parse(options.body)
 const results={animals:{species_cow:1},production:{count:1, milk:0,eggs:0,births:0,deaths:0,harvest:0,fish:6.5,meat:0},sales:{count:2,sales:200,received:150,due:50}}
 const d={results,today:'2026-12-20',from:'2026-11-01',to:'2026-11-30',allBranches:true}
 if(compareTo)d.comparison={results:{production:{...results.production,fish:5}},from:'2026-10-02',to:'2026-10-31'}
 return new Response(JSON.stringify(d),{headers:{'content-type':'application/json'}})
}
createRoot(document.querySelector('#root')).render(<MemoryRouter initialEntries={['/dashboard']}><ChatPanel open bn={false} branchId="all" onClose={()=>{}} />{!narrow && <iframe title="Mobile" style={{border:0,width:320,height:620}} src="/chashi-preview.html?mobile"/>}</MemoryRouter>)
