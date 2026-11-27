# アイコン生成（再生成用）: python3 make_icons.py  … リスニング（ヘッドホン）＋単語（カード「A→あ」）、下に「英語」
from PIL import Image, ImageDraw, ImageFont
F='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
def icon(size, pad, path):
    S=size*4; im=Image.new('RGBA',(S,S),(15,94,87,255)); d=ImageDraw.Draw(im)
    d.polygon([(S,0),(S,S),(0,S)],fill=(31,78,121,255))      # 右下は単語クイズの青
    inner=S*(1-2*pad); top=S*pad; left=S*pad
    W=(255,255,255,255); Y=(255,214,102,255)
    # ヘッドホン（左上）
    w=max(4,int(inner*0.055)); r=inner*0.19; cx=left+inner*0.30; cy=top+inner*0.30
    d.arc([cx-r,cy-r,cx+r,cy+r],180,360,fill=W,width=w)
    for sx in (-1,1):
        x=cx+sx*r; d.rounded_rectangle([x-inner*0.055,cy-inner*0.01,x+inner*0.055,cy+inner*0.15],radius=inner*0.03,fill=Y)
    # 単語カード（右）
    x0=left+inner*0.56; y0=top+inner*0.12; x1=left+inner*0.96; y1=top+inner*0.50
    d.rounded_rectangle([x0,y0,x1,y1],radius=inner*0.05,fill=W)
    f1=ImageFont.truetype(F,int(inner*0.16)); t='A'; tw=d.textlength(t,font=f1)
    d.text(((x0+x1)/2-tw/2,y0+inner*0.02),t,font=f1,fill=(31,78,121,255))
    f2=ImageFont.truetype(F,int(inner*0.11)); t='あ'; tw=d.textlength(t,font=f2)
    d.text(((x0+x1)/2-tw/2,y0+inner*0.21),t,font=f2,fill=(15,94,87,255))
    f=ImageFont.truetype(F,int(inner*0.27)); t='英語'; tw=d.textlength(t,font=f)
    d.text((S/2-tw/2,top+inner*0.56),t,font=f,fill=W)
    im.resize((size,size),Image.LANCZOS).convert('RGB').save(path,optimize=True)
icon(180,0.10,'icons/apple-touch-icon.png'); icon(192,0.10,'icons/icon-192.png')
icon(512,0.10,'icons/icon-512.png'); icon(512,0.20,'icons/icon-maskable-512.png')
