export function bookmarkletHref(origin: string): string {
  const save = JSON.stringify(`${origin}/save?url=`);
  // void() stops the browser replacing the page with window.open's return value.
  return `javascript:void(window.open(${save}+encodeURIComponent(location.href)+"&title="+encodeURIComponent(document.title)))`;
}
