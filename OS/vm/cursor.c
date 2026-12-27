/* The desktop's mouse pointer reaches the window upside down: virglrenderer turns the picture over, but the
   desktop inside already drew it the right way up. The arrow then points at a spot far from where a click lands.
   Loaded in front of virglrenderer, this turns the picture back. */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdint.h>
#include <stddef.h>

void *virgl_renderer_get_cursor_data(uint32_t id, uint32_t *w, uint32_t *h) {
  static void *(*real)(uint32_t, uint32_t *, uint32_t *);
  if (!real) {
    /* QEMU loads virglrenderer as a private add-on, so it has to be asked for by name. */
    void *lib = dlopen("libvirglrenderer.so.1", RTLD_LAZY | RTLD_NOLOAD);
    if (!lib || !(real = dlsym(lib, "virgl_renderer_get_cursor_data"))) return NULL;
  }
  uint32_t *p = real(id, w, h);
  if (!p) return p;
  for (uint32_t y = 0; y < *h / 2; y++)
    for (uint32_t x = 0; x < *w; x++) {
      uint32_t *a = p + (size_t)y * *w + x, *b = p + (size_t)(*h - 1 - y) * *w + x, t = *a;
      *a = *b; *b = t;
    }
  return p;
}
