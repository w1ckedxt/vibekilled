// A timeless social preview. Outages can resolve while a link is in someone's feed.
export async function makeShare(page) {
  await page.setViewportSize({width:1200,height:630});
  await page.setContent(`<!doctype html><html lang="en"><head><link rel="icon" href="/ghost.svg"><link rel="stylesheet" href="/app.css">
<style>
body{background:#151238;overflow:hidden;padding:0 0 0 72px}
img.scene{position:absolute;width:100%;height:100%;left:0;top:0;object-fit:cover;object-position:69% center;z-index:-3}
body:before{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#141032 0%,#171334ef 25%,#171334af 44%,transparent 63%);z-index:-2}
body:after{content:'';position:absolute;inset:0;border:12px solid #fff1;z-index:-1}
.brand{font-size:58px;margin-top:67px}.brand img{width:53px;height:53px;margin-right:18px}
h1{font-size:113px;line-height:.91;margin:64px 0 48px;letter-spacing:-.4px}
h1 span{color:#ffd287}
p{font-size:26px;color:#e3defb;letter-spacing:-.5px}
</style></head>
<body><img class="scene" src="/art/open.webp" alt="">
<div class="brand"><img src="/ghost.svg" alt="">VibeKilled<span>.rip</span></div>
<h1>AI is down?<br><span>Gather here.</span></h1>
<p>Live AI status &nbsp;·&nbsp; Outage chat &nbsp;·&nbsp; Radio Flamingo</p>
</body></html>`);
  await page.evaluate(async()=>{ await Promise.all([document.fonts.ready,...Array.from(document.images,i=>i.decode())]); });
  await page.screenshot({path:'site/static/art/share.jpg',type:'jpeg',quality:94});
}
