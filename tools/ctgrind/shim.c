// The requests of Valgrind are macros with inline assembly, so Blood cannot make them itself.
// The method is from tools/ctgrind of https://github.com/anomalyco/blood.
#include <stddef.h>
#include <stdint.h>
#include <valgrind/memcheck.h>

__attribute__((noinline)) void ctgrind_mark(void *bytes, size_t len) {
    (void)VALGRIND_MAKE_MEM_UNDEFINED(bytes, len);
}

__attribute__((noinline)) void ctgrind_unmark(void *bytes, size_t len) {
    (void)VALGRIND_MAKE_MEM_DEFINED(bytes, len);
}

__attribute__((noinline)) uint64_t ctgrind_unmark_number(uint64_t number) {
    (void)VALGRIND_MAKE_MEM_DEFINED(&number, sizeof(number));
    __asm__ volatile("" : "+m"(number) : : "memory");
    return number;
}

__attribute__((noinline)) uint32_t ctgrind_running(void) { return (uint32_t)RUNNING_ON_VALGRIND; }
