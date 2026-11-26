# アイコン生成（再生成用）: python3 make_icons.py
from PIL import Image, ImageDraw, ImageFont
F='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
def icon(size, pad, path):
    S=size*4; im=Image.new('RGBA',(S,S),(15,94,87,255)); d=ImageDraw.Draw(im)
    inner=S*(1-2*pad); top=S*pad; cx=S/2
    # ヘッドホン
    w=max(4,int(inner*0.07)); r=inner*0.30; cy=top+inner*0.40
    d.arc([cx-r,cy-r,cx+r,cy+r],180,360,fill=(255,255,255,255),width=w)
    for sx in (-1,1):
        x=cx+sx*r; d.rounded_rectangle([x-inner*0.075,cy-inner*0.02,x+inner*0.075,cy+inner*0.20],radius=inner*0.04,fill=(255,214,102,255))
    f=ImageFont.truetype(F,int(inner*0.26))
    t='聴く'; tw=d.textlength(t,font=f); d.text((cx-tw/2,top+inner*0.64),t,font=f,fill=(255,255,255,255))
    im.resize((size,size),Image.LANCZOS).convert('RGB').save(path,optimize=True)
icon(180,0.10,'icons/apple-touch-icon.png'); icon(192,0.10,'icons/icon-192.png')
icon(512,0.10,'icons/icon-512.png'); icon(512,0.20,'icons/icon-maskable-512.png')
