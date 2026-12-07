function Header(h)
  if h.level==1 then
    return {pandoc.RawBlock('openxml','<w:p><w:r><w:br w:type="page"/></w:r></w:p>'), h}
  end
end
