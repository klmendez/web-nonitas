// Run with Vite on 127.0.0.1:5196 and playwright + axe-core installed locally.
// No external traffic. Fixtures only, including for writes and realtime.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const url = 'http://127.0.0.1:5196/admin'
const now = new Date().toISOString()
const user = { id:'local', email:'admin@example.test' }
const product = { id:'p1',name:'Yogurt de maracuyá 12 oz',category:'Yogures',item_type:'bebida',description:'Artesanal',price:4500,available:true,quantity:42 }
const dates = {created_at:now,updated_at:now}
const order = {...dates,id:'o1',order_number:'V345',customer:{nombres:'Andrea Gómez',celular:'3000000000',mesa:1},items:[{id:'a',product,qty:2,price:4500,subtotal:9000}],total:9000,subtotal:9000,delivery:0,service:'local',status:'registrado',payment_method:'efectivo'}
const db = {
  user, is_avena_staff:true,is_la_tuba_admin:true,nonitas_table_layout:{tables:3,bars:2},
  catalog_items:[product],sale_catalog:[product],orders:[order],
  inventory_items:[{...product,unit:'unidad',stock_tracked:true,minimum_quantity:2}],
  contacts:[{...dates,id:'c1',name:'Andrea Gómez',phone:'3000000000',order_count:5,total_spent:45000,birthday:'1990-12-20',tags:['Frecuente']}],
  reviews:[{...dates,id:'r1',name:'Andrea',rating:5,comment:'Excelente servicio',approved:false}],
  promotions:[{id:'pr1',active:true,data:{nombre:'Descuento de prueba',tipo:'porcentaje',valor:10,usosActuales:1}}],
  la_tuba_statistics:{orders:1,active_orders:1,cancelled:0,order_total:9000,collected:0,outstanding:9000,refunded:0,cash:0,transfer:0,customers:1,prospects:0,products:[{name:product.name,quantity:2}],services:[{name:'local',count:1}]}
}
const sections = 'inicio registrar-venta tomar-pedido mesas pedidos breb usuarios clientes cumpleanos productos inventario promociones resenas estadisticas'.split(' ')
async function test(browser) {
  const page = await browser.newPage({reducedMotion:'reduce'})
  page.setDefaultTimeout(6000)
  const errors = new Set()
  page.on('pageerror',e=>errors.add(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.add(m.text().slice(0,200))})
  await page.routeWebSocket(/.*/,()=>{})
  await page.route('**/*',async route=>{
    const req=route.request(), u=new URL(req.url())
    if(u.origin === new URL(url).origin) return route.continue()
    const key=u.pathname.split('/').pop()
    let json=db[key]??[]
    if(Array.isArray(json) && req.headers().accept?.includes('vnd.pgrst.object')) json=json[0]??null
    await route.fulfill({json})
  })
  await page.addInitScript(user=>localStorage.setItem('sb-ocmwzvrtouzcdshzwxci-auth-token',JSON.stringify({user,access_token:'mock',refresh_token:'mock',expires_at:Math.floor(Date.now()/1000)+3600})),user)
  for(const id of sections) {
    await page.setViewportSize({width:1440,height:900})
    await page.goto(url+'?seccion='+id)
    await page.waitForFunction(()=>document.querySelector('main') && !document.querySelector('.panel-skeleton,[aria-busy=true]') && !/Cargando/.test(document.querySelector('main').innerText))
    await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')})
    const issues=[]
    for(const width of [1920,1440,1024,768,430,390,375,320]) {
      await page.setViewportSize({width,height:width===768?432:width===320?568:840})
      await page.waitForTimeout(65)
      const overflow=await page.evaluate(()=>{const vw=document.documentElement.clientWidth;return [...document.querySelectorAll('main,main *,header,nav')].filter(el=>{const r=el.getBoundingClientRect();return r.width>1 && r.right>vw+1 && !el.closest('[data-scroll-x],.sale-frequent,.sr-only,thead,svg,[inert]')}).map(el=>el.localName+'.'+String(el.className).slice(0,25)).concat(document.documentElement.scrollWidth>vw+1?['página']:[]).slice(-5)})
      if(overflow.length) issues.push([width,overflow.join(' ')])
      if(process.env.SHOTS && [1440,390,320].includes(width)) await page.screenshot({path:process.env.SHOTS+'/'+id+width+'.png'})
    }
    const a11y=await page.evaluate(async()=> (await window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>n.html.slice(0,100))]))
    console.log(id,JSON.stringify(issues),JSON.stringify(a11y))
    if(issues.length || a11y.length) process.exitCode=1
  }
  console.log([...errors])
  assert.equal(errors.size,0)
}
chromium.launch({headless:true}).then(async browser=>{try{await test(browser)}finally{await browser.close()}})
