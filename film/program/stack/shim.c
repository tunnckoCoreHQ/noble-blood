#ifndef PLACE
#define PLACE 7952
#endif
// Prints the bytes of the stack around the made-up nonce, from below the caller, and nothing when it is gone.
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
static uint8_t copy[8192];
static size_t place;
__attribute__((noinline)) void stack_nonce(uint8_t *out, size_t len) {
    uint64_t z = 0x6e6f626c65;
    for (size_t i = 0; i < len; i++) { z ^= z << 13; z ^= z >> 7; z ^= z << 17; ((volatile uint8_t *)out)[i] = (uint8_t)(z >> 24); }
}
// What a real function leaves around a secret: here, numbers of a simple computation.
__attribute__((noinline)) void stack_work(uint8_t *out, size_t len) {
    uint64_t z = len + 0x9e3779b97f4a7c15;
    for (size_t i = 0; i < len; i++) { z = z * 6364136223846793005u + 1442695040888963407u; ((volatile uint8_t *)out)[i] = (uint8_t)(z >> 56); }
}
__attribute__((noinline)) void stack_take(void) {
    volatile uint8_t *top = (volatile uint8_t *)__builtin_frame_address(0) + 160;
    for (size_t i = 0; i < sizeof copy; i++) copy[sizeof copy - 1 - i] = top[-(ptrdiff_t)i];
}
// The place of the nonce is the same in each run, so it is an argument of the build: 7936 from the start of the copy.
__attribute__((noinline)) void stack_show(void) {
    uint8_t nonce[32]; stack_nonce(nonce, 32);
    for (size_t i = 64; i + 80 <= sizeof copy && !place; i++) {
        size_t same = 0; while (same < 32 && copy[i + same] == nonce[same]) same++;
        if (same == 32) place = i;
    }
    printf(place ? "the nonce is on the stack, at %zu\n" : "the nonce is gone\n", place);
    size_t from = (place ? place : PLACE) - 64;
    for (size_t j = 0; j < 144; j++) printf("%02x%s", copy[from + j], j % 16 == 15 ? "\n" : " ");
}
