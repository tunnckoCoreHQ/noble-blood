/*
 * The calls of AWS-LC, and of the reference code of Argon2, for `noble_blood.awslc`. EARLY PRE-ALPHA and UNAUDITED. Do not use in production.
 *
 * Every function gives NB_DONE, NB_REFUSED for an input that everybody can see is wrong, or NB_FAILED when AWS-LC
 * itself fails, such as without memory. It holds no state between two calls, draws no random bytes but for RSA and
 * noble_blood_ecdsa_sign, and clears the error queue of AWS-LC, which could hold what an earlier call left. `sys.blood` declares the same functions.
 *
 * AWS-LC wipes what it allocates when it frees it. Each secret in a variable of this file is wiped here.
 */

#include <stdint.h>
#include <string.h>

#include <argon2.h>
#include <openssl/aead.h>
#include <openssl/base.h>
#include <openssl/bn.h>
#include <openssl/bytestring.h>
#include <openssl/curve25519.h>
#include <openssl/digest.h>
#include <openssl/ec.h>
#include <openssl/ec_key.h>
#include <openssl/ecdh.h>
#include <openssl/ecdsa.h>
#include <openssl/err.h>
#include <openssl/evp.h>
#include <openssl/experimental/kem_deterministic_api.h>
#include <openssl/hkdf.h>
#include <openssl/hmac.h>
#include <openssl/mem.h>
#include <openssl/nid.h>
#include <openssl/rsa.h>
#include <openssl/sha.h>

#ifndef OPENSSL_IS_AWSLC
#error "noble_blood.awslc needs the headers of AWS-LC"
#endif

#define NB_DONE 1
#define NB_REFUSED 0
#define NB_FAILED (-1)

#define NB_ML_KEM_SEED 64
#define NB_ML_KEM_RANDOMNESS 32
#define NB_ML_KEM_SHARED 32
#define NB_ML_DSA_SEED 32

static int32_t finish(int32_t status) {
    ERR_clear_error();
    return status;
}

/* AWS-LC gets a pointer that is not NULL, also for no bytes. */
static const uint8_t *bytes_or_empty(const uint8_t *bytes, size_t len) {
    static const uint8_t empty = 0;
    return len == 0 ? &empty : bytes;
}

/* The numbers are the ones of `hash_number` in awslc.blood. */
static const EVP_MD *hash_of(uint32_t hash) {
    switch (hash) {
        case 1: return EVP_sha256();
        case 2: return EVP_sha384();
        case 3: return EVP_sha512();
        case 4: return EVP_sha3_224();
        case 5: return EVP_sha3_256();
        case 6: return EVP_sha3_384();
        case 7: return EVP_sha3_512();
        case 8: return EVP_keccak256();
        default: return NULL;
    }
}

int32_t noble_blood_digest(uint32_t hash, const uint8_t *data, size_t data_len, uint8_t *out, size_t out_len) {
    const EVP_MD *md = hash_of(hash);
    if (md == NULL || out_len != EVP_MD_size(md)) return NB_FAILED;
    int ok = EVP_Digest(bytes_or_empty(data, data_len), data_len, out, NULL, md, NULL);
    return finish(ok == 1 ? NB_DONE : NB_FAILED);
}

int32_t noble_blood_shake256(const uint8_t *data, size_t data_len, uint8_t *out, size_t out_len) {
    EVP_MD_CTX *ctx = EVP_MD_CTX_new();
    int ok = ctx != NULL && EVP_DigestInit_ex(ctx, EVP_shake256(), NULL) == 1 &&
             EVP_DigestUpdate(ctx, bytes_or_empty(data, data_len), data_len) == 1 &&
             EVP_DigestFinalXOF(ctx, out, out_len) == 1;
    EVP_MD_CTX_free(ctx);
    return finish(ok ? NB_DONE : NB_FAILED);
}

/*
 * A running SHA-2 as its eight words and the bytes that it has read, a multiple of a block. The struct of AWS-LC is
 * public, so the words go in and out, and no pointer leaves C.
 */
int32_t noble_blood_sha2_blocks(uint32_t hash, uint8_t *words, size_t words_len, uint64_t read, const uint8_t *data, size_t data_len, uint8_t *out, size_t out_len) {
    const EVP_MD *md = hash_of(hash);
    int ok = 0;
    if (md == NULL || hash > 3 || read % EVP_MD_block_size(md) != 0) return NB_FAILED;

    if (hash == 1) {
        SHA256_CTX ctx;
        if (words_len != sizeof(ctx.h) || SHA256_Init(&ctx) != 1) return NB_FAILED;
        if (read != 0) memcpy(ctx.h, words, words_len);
        ctx.Nl = (uint32_t)(read << 3);
        ctx.Nh = (uint32_t)(read >> 29);
        ok = SHA256_Update(&ctx, bytes_or_empty(data, data_len), data_len);
        if (out_len == 0) memcpy(words, ctx.h, words_len);
        else ok = ok && out_len == SHA256_DIGEST_LENGTH && SHA256_Final(out, &ctx);
        OPENSSL_cleanse(&ctx, sizeof(ctx));
    } else {
        SHA512_CTX ctx;
        if (words_len != sizeof(ctx.h) || (hash == 2 ? SHA384_Init(&ctx) : SHA512_Init(&ctx)) != 1) return NB_FAILED;
        if (read != 0) memcpy(ctx.h, words, words_len);
        ctx.Nl = read << 3;
        ctx.Nh = read >> 61;
        ok = SHA512_Update(&ctx, bytes_or_empty(data, data_len), data_len);
        if (out_len == 0) memcpy(words, ctx.h, words_len);
        else ok = ok && out_len == EVP_MD_size(md) && (hash == 2 ? SHA384_Final(out, &ctx) : SHA512_Final(out, &ctx));
        OPENSSL_cleanse(&ctx, sizeof(ctx));
    }
    return finish(ok ? NB_DONE : NB_FAILED);
}

int32_t noble_blood_hmac(uint32_t hash, const uint8_t *key, size_t key_len, const uint8_t *data, size_t data_len, uint8_t *out, size_t out_len) {
    const EVP_MD *md = hash_of(hash);
    unsigned int written = 0;
    if (md == NULL || out_len != EVP_MD_size(md)) return NB_FAILED;
    int ok = HMAC(md, bytes_or_empty(key, key_len), key_len, bytes_or_empty(data, data_len), data_len, out, &written) != NULL;
    return finish(ok && written == out_len ? NB_DONE : NB_FAILED);
}

int32_t noble_blood_hkdf_expand(uint32_t hash, const uint8_t *key, size_t key_len, const uint8_t *info, size_t info_len, uint8_t *out, size_t out_len) {
    const EVP_MD *md = hash_of(hash);
    if (md == NULL) return NB_FAILED;
    int ok = HKDF_expand(out, out_len, md, bytes_or_empty(key, key_len), key_len, bytes_or_empty(info, info_len), info_len);
    return finish(ok == 1 ? NB_DONE : NB_FAILED);
}

int32_t noble_blood_pbkdf2(uint32_t hash, const uint8_t *password, size_t password_len, const uint8_t *salt, size_t salt_len, uint32_t iterations, uint8_t *out, size_t out_len) {
    const EVP_MD *md = hash_of(hash);
    if (md == NULL || iterations == 0) return NB_FAILED;
    int ok = PKCS5_PBKDF2_HMAC((const char *)bytes_or_empty(password, password_len), password_len, bytes_or_empty(salt, salt_len), salt_len, iterations, md, out_len, out);
    return finish(ok == 1 ? NB_DONE : NB_FAILED);
}

/* The numbers are the ones of `argon2_number` in awslc.blood. All lanes run in this thread, one after the other. */
int32_t noble_blood_argon2(uint32_t kind, const uint8_t *password, size_t password_len, const uint8_t *salt, size_t salt_len, const uint8_t *secret, size_t secret_len, const uint8_t *extra, size_t extra_len, uint32_t memory_kib, uint32_t passes, uint32_t lanes, uint8_t *out, size_t out_len) {
    static const argon2_type types[] = {Argon2_d, Argon2_i, Argon2_id};
    if (kind < 1 || kind > 3) return NB_FAILED;
    if (password_len > UINT32_MAX || salt_len > UINT32_MAX || secret_len > UINT32_MAX || extra_len > UINT32_MAX || out_len > UINT32_MAX) return NB_FAILED;

    /* The pointers of the context are not const, but without a flag to wipe the input nothing writes to them. */
    argon2_context context = {
        .out = out, .outlen = (uint32_t)out_len,
        .pwd = (uint8_t *)bytes_or_empty(password, password_len), .pwdlen = (uint32_t)password_len,
        .salt = (uint8_t *)bytes_or_empty(salt, salt_len), .saltlen = (uint32_t)salt_len,
        .secret = (uint8_t *)bytes_or_empty(secret, secret_len), .secretlen = (uint32_t)secret_len,
        .ad = (uint8_t *)bytes_or_empty(extra, extra_len), .adlen = (uint32_t)extra_len,
        .t_cost = passes, .m_cost = memory_kib, .lanes = lanes, .threads = 1,
        .version = ARGON2_VERSION_13, .flags = ARGON2_DEFAULT_FLAGS,
    };
    int status = argon2_ctx(&context, types[kind - 1]);
    if (status == ARGON2_OK) return NB_DONE;
    return status == ARGON2_MEMORY_ALLOCATION_ERROR ? NB_REFUSED : NB_FAILED;
}

/* Of all that AWS-LC refuses here, only the missing memory is no bug of the caller. */
int32_t noble_blood_scrypt(const uint8_t *password, size_t password_len, const uint8_t *salt, size_t salt_len, uint32_t cost_log2, uint32_t block_size, uint32_t lanes, uint8_t *out, size_t out_len) {
    if (cost_log2 > 63) return NB_FAILED;
    ERR_clear_error();
    int ok = EVP_PBE_scrypt((const char *)bytes_or_empty(password, password_len), password_len, bytes_or_empty(salt, salt_len), salt_len, UINT64_C(1) << cost_log2, block_size, lanes, SIZE_MAX, out, out_len);
    if (ok == 1) return finish(NB_DONE);
    return finish(ERR_GET_REASON(ERR_peek_last_error()) == ERR_R_MALLOC_FAILURE ? NB_REFUSED : NB_FAILED);
}

/* The numbers are the ones of `cipher_number` in awslc.blood. */
static const EVP_AEAD *cipher_of(uint32_t cipher) {
    switch (cipher) {
        case 1: return EVP_aead_aes_128_gcm();
        case 2: return EVP_aead_aes_256_gcm();
        case 3: return EVP_aead_chacha20_poly1305();
        case 4: return EVP_aead_xchacha20_poly1305();
        default: return NULL;
    }
}

static int cipher_start(EVP_AEAD_CTX *ctx, uint32_t cipher, size_t key_len, const uint8_t *key, size_t nonce_len) {
    const EVP_AEAD *aead = cipher_of(cipher);
    EVP_AEAD_CTX_zero(ctx);
    return aead != NULL && key_len == EVP_AEAD_key_length(aead) && nonce_len == EVP_AEAD_nonce_length(aead) &&
           EVP_AEAD_max_overhead(aead) == 16 && EVP_AEAD_CTX_init(ctx, aead, key, key_len, 16, NULL) == 1;
}

int32_t noble_blood_encrypt(uint32_t cipher, const uint8_t *key, size_t key_len, const uint8_t *nonce, size_t nonce_len, const uint8_t *extra, size_t extra_len, const uint8_t *message, size_t message_len, uint8_t *out, size_t out_len) {
    EVP_AEAD_CTX ctx;
    size_t written = 0;
    int ok = cipher_start(&ctx, cipher, key_len, key, nonce_len) &&
             EVP_AEAD_CTX_seal(&ctx, out, &written, out_len, nonce, nonce_len, bytes_or_empty(message, message_len), message_len, bytes_or_empty(extra, extra_len), extra_len) == 1 &&
             written == out_len;
    EVP_AEAD_CTX_cleanup(&ctx);
    OPENSSL_cleanse(&ctx, sizeof(ctx));
    return finish(ok ? NB_DONE : NB_FAILED);
}

/* A wrong tag is the only thing that EVP_AEAD_CTX_open can refuse here, because every length is checked before. */
int32_t noble_blood_decrypt(uint32_t cipher, const uint8_t *key, size_t key_len, const uint8_t *nonce, size_t nonce_len, const uint8_t *extra, size_t extra_len, const uint8_t *ciphertext, size_t ciphertext_len, uint8_t *out, size_t out_len) {
    EVP_AEAD_CTX ctx;
    uint8_t none = 0;
    size_t written = 0;
    int32_t status = NB_FAILED;
    if (ciphertext_len >= 16 && out_len == ciphertext_len - 16 && cipher_start(&ctx, cipher, key_len, key, nonce_len)) {
        int ok = EVP_AEAD_CTX_open(&ctx, out_len == 0 ? &none : out, &written, out_len, nonce, nonce_len, ciphertext, ciphertext_len, bytes_or_empty(extra, extra_len), extra_len);
        status = ok == 1 && written == out_len ? NB_DONE : NB_REFUSED;
        EVP_AEAD_CTX_cleanup(&ctx);
        OPENSSL_cleanse(&ctx, sizeof(ctx));
    }
    if (status != NB_DONE && out_len > 0) OPENSSL_cleanse(out, out_len);
    return finish(status);
}

int32_t noble_blood_ed25519_public_key(const uint8_t *seed, size_t seed_len, uint8_t *out, size_t out_len) {
    uint8_t expanded[ED25519_PRIVATE_KEY_LEN];
    if (seed_len != ED25519_SEED_LEN || out_len != ED25519_PUBLIC_KEY_LEN) return NB_FAILED;
    ED25519_keypair_from_seed(out, expanded, seed);
    OPENSSL_cleanse(expanded, sizeof(expanded));
    return finish(NB_DONE);
}

int32_t noble_blood_ed25519_sign(const uint8_t *seed, size_t seed_len, const uint8_t *message, size_t message_len, uint8_t *out, size_t out_len) {
    uint8_t expanded[ED25519_PRIVATE_KEY_LEN];
    uint8_t public_key[ED25519_PUBLIC_KEY_LEN];
    if (seed_len != ED25519_SEED_LEN || out_len != ED25519_SIGNATURE_LEN) return NB_FAILED;
    ED25519_keypair_from_seed(public_key, expanded, seed);
    int ok = ED25519_sign(out, bytes_or_empty(message, message_len), message_len, expanded);
    OPENSSL_cleanse(expanded, sizeof(expanded));
    return finish(ok == 1 ? NB_DONE : NB_FAILED);
}

int32_t noble_blood_ed25519_verify(const uint8_t *public_key, size_t public_key_len, const uint8_t *message, size_t message_len, const uint8_t *signature, size_t signature_len) {
    if (public_key_len != ED25519_PUBLIC_KEY_LEN || signature_len != ED25519_SIGNATURE_LEN) return NB_FAILED;
    int ok = ED25519_verify(bytes_or_empty(message, message_len), message_len, signature, public_key);
    return finish(ok == 1 ? NB_DONE : NB_REFUSED);
}

int32_t noble_blood_x25519_public_key(const uint8_t *secret, size_t secret_len, uint8_t *out, size_t out_len) {
    if (secret_len != X25519_PRIVATE_KEY_LEN || out_len != X25519_PUBLIC_VALUE_LEN) return NB_FAILED;
    X25519_public_from_private(out, secret);
    return finish(NB_DONE);
}

/* X25519 gives zero, and nothing else is refused, for the few public keys of a small order. */
int32_t noble_blood_x25519(const uint8_t *secret, size_t secret_len, const uint8_t *public_key, size_t public_key_len, uint8_t *out, size_t out_len) {
    if (secret_len != X25519_PRIVATE_KEY_LEN || public_key_len != X25519_PUBLIC_VALUE_LEN || out_len != X25519_SHARED_KEY_LEN) return NB_FAILED;
    int ok = X25519(out, secret, public_key);
    return finish(ok == 1 ? NB_DONE : NB_REFUSED);
}

/* The numbers are the ones of `curve_number` in awslc.blood. The groups are constants of AWS-LC. */
static const EC_GROUP *curve_of(uint32_t curve) {
    switch (curve) {
        case 1: return EC_group_p256();
        case 2: return EC_group_secp256k1();
        case 3: return EC_group_p384();
        default: return NULL;
    }
}

/* The bytes of a coordinate. On these curves a scalar has as many. */
static size_t coordinate_len(const EC_GROUP *group) {
    return (EC_GROUP_get_degree(group) + 7) / 8;
}

/* The point of a compressed public key, or NULL. AWS-LC takes other forms too, but none of them has this length. */
static EC_POINT *read_point(const EC_GROUP *group, const uint8_t *public_key, size_t public_key_len, int32_t *status) {
    *status = NB_FAILED;
    if (public_key_len != 1 + coordinate_len(group)) return NULL;
    EC_POINT *point = EC_POINT_new(group);
    if (point == NULL) return NULL;
    *status = NB_REFUSED;
    if ((public_key[0] == 2 || public_key[0] == 3) && EC_POINT_oct2point(group, point, public_key, public_key_len, NULL) == 1) return point;
    EC_POINT_free(point);
    return NULL;
}

/* The caller checked that the secret key is from 1 to the order minus 1, and AWS-LC checks it again. */
static EC_KEY *read_secret_key(const EC_GROUP *group, const uint8_t *secret, size_t secret_len) {
    if (secret_len != coordinate_len(group)) return NULL;
    EC_KEY *key = EC_KEY_new();
    BIGNUM *number = BN_bin2bn(secret, secret_len, NULL);
    int ok = key != NULL && number != NULL && EC_KEY_set_group(key, group) == 1 && EC_KEY_set_private_key(key, number) == 1;
    BN_clear_free(number);
    if (ok) return key;
    EC_KEY_free(key);
    return NULL;
}

int32_t noble_blood_curve_public_key(uint32_t curve, const uint8_t *secret, size_t secret_len, uint8_t *out, size_t out_len) {
    const EC_GROUP *group = curve_of(curve);
    if (group == NULL || out_len != 1 + coordinate_len(group)) return NB_FAILED;
    EC_KEY *key = read_secret_key(group, secret, secret_len);
    EC_POINT *point = EC_POINT_new(group);
    int ok = key != NULL && point != NULL && EC_POINT_mul(group, point, EC_KEY_get0_private_key(key), NULL, NULL, NULL) == 1 &&
             EC_POINT_point2oct(group, point, POINT_CONVERSION_COMPRESSED, out, out_len, NULL) == out_len;
    EC_POINT_free(point);
    EC_KEY_free(key);
    return finish(ok ? NB_DONE : NB_FAILED);
}

int32_t noble_blood_ecdh(uint32_t curve, const uint8_t *secret, size_t secret_len, const uint8_t *public_key, size_t public_key_len, uint8_t *out, size_t out_len) {
    const EC_GROUP *group = curve_of(curve);
    int32_t status = NB_FAILED;
    if (group == NULL || out_len != coordinate_len(group)) return NB_FAILED;
    EC_POINT *point = read_point(group, public_key, public_key_len, &status);
    if (point == NULL) return finish(status);
    EC_KEY *key = read_secret_key(group, secret, secret_len);
    int ok = key != NULL && ECDH_compute_key(out, out_len, point, key, NULL) == (int)out_len;
    EC_KEY_free(key);
    EC_POINT_free(point);
    return finish(ok ? NB_DONE : NB_FAILED);
}

/*
 * The signature is `r` and then `s`, and the digest is as long as each of them. AWS-LC draws the nonce itself, and mixes the secret key
 * and the digest into the draw. It does not check the signature. It fails only without memory.
 */
int32_t noble_blood_ecdsa_sign(uint32_t curve, const uint8_t *secret, size_t secret_len, const uint8_t *digest, size_t digest_len, uint8_t *out, size_t out_len) {
    const EC_GROUP *group = curve_of(curve);
    if (group == NULL || digest_len != coordinate_len(group) || out_len != 2 * digest_len) return NB_FAILED;
    EC_KEY *key = read_secret_key(group, secret, secret_len);
    ECDSA_SIG *numbers = key == NULL ? NULL : ECDSA_do_sign(digest, digest_len, key);
    int ok = numbers != NULL && BN_bn2bin_padded(out, digest_len, ECDSA_SIG_get0_r(numbers)) == 1 &&
             BN_bn2bin_padded(out + digest_len, digest_len, ECDSA_SIG_get0_s(numbers)) == 1;
    ECDSA_SIG_free(numbers);
    EC_KEY_free(key);
    return finish(ok ? NB_DONE : NB_FAILED);
}

/* Everything here is public. The signature is `r` and then `s`, and the digest is as long as each of them. */
int32_t noble_blood_ecdsa_verify(uint32_t curve, const uint8_t *public_key, size_t public_key_len, const uint8_t *digest, size_t digest_len, const uint8_t *signature, size_t signature_len) {
    const EC_GROUP *group = curve_of(curve);
    int32_t status = NB_FAILED;
    if (group == NULL || digest_len != coordinate_len(group) || signature_len != 2 * digest_len) return NB_FAILED;
    EC_POINT *point = read_point(group, public_key, public_key_len, &status);
    if (point == NULL) return finish(status);

    status = NB_FAILED;
    EC_KEY *key = EC_KEY_new();
    ECDSA_SIG *numbers = ECDSA_SIG_new();
    BIGNUM *r = BN_bin2bn(signature, digest_len, NULL);
    BIGNUM *s = BN_bin2bn(signature + digest_len, digest_len, NULL);
    if (key != NULL && numbers != NULL && r != NULL && s != NULL && EC_KEY_set_group(key, group) == 1 && EC_KEY_set_public_key(key, point) == 1 &&
        ECDSA_SIG_set0(numbers, r, s) == 1) {
        r = NULL;
        s = NULL;
        status = ECDSA_do_verify(digest, digest_len, numbers, key) == 1 ? NB_DONE : NB_REFUSED;
    }
    BN_free(r);
    BN_free(s);
    ECDSA_SIG_free(numbers);
    EC_KEY_free(key);
    EC_POINT_free(point);
    return finish(status);
}

static int ml_kem_of(uint32_t size) {
    switch (size) {
        case 512: return NID_MLKEM512;
        case 768: return NID_MLKEM768;
        case 1024: return NID_MLKEM1024;
        default: return NID_undef;
    }
}

/* The key pair of the seed `d` and then `z` of FIPS 203. */
static EVP_PKEY *ml_kem_key(uint32_t size, const uint8_t *seed, size_t seed_len) {
    EVP_PKEY *key = NULL;
    EVP_PKEY_CTX *ctx = EVP_PKEY_CTX_new_id(EVP_PKEY_KEM, NULL);
    int ok = seed_len == NB_ML_KEM_SEED && ctx != NULL && EVP_PKEY_CTX_kem_set_params(ctx, ml_kem_of(size)) == 1 &&
             EVP_PKEY_keygen_init(ctx) == 1 && EVP_PKEY_keygen_deterministic(ctx, &key, seed, &seed_len) == 1;
    EVP_PKEY_CTX_free(ctx);
    if (ok) return key;
    EVP_PKEY_free(key);
    return NULL;
}

int32_t noble_blood_ml_kem_public_key(uint32_t size, const uint8_t *seed, size_t seed_len, uint8_t *out, size_t out_len) {
    EVP_PKEY *key = ml_kem_key(size, seed, seed_len);
    size_t written = out_len;
    int ok = key != NULL && EVP_PKEY_get_raw_public_key(key, out, &written) == 1 && written == out_len;
    EVP_PKEY_free(key);
    return finish(ok ? NB_DONE : NB_FAILED);
}

/* Section 7.2 of FIPS 203 refuses a public key with a number that is not below q. AWS-LC checks that by itself. */
int32_t noble_blood_ml_kem_encapsulate(uint32_t size, const uint8_t *public_key, size_t public_key_len, const uint8_t *randomness, size_t randomness_len, uint8_t *ciphertext, size_t ciphertext_len, uint8_t *shared, size_t shared_len) {
    int32_t status = NB_FAILED;
    if (randomness_len != NB_ML_KEM_RANDOMNESS || shared_len != NB_ML_KEM_SHARED) return NB_FAILED;
    EVP_PKEY *key = EVP_PKEY_kem_new_raw_public_key(ml_kem_of(size), public_key, public_key_len);
    EVP_PKEY_CTX *ctx = key == NULL ? NULL : EVP_PKEY_CTX_new(key, NULL);
    size_t written = ciphertext_len, shared_written = shared_len;
    if (ctx != NULL) {
        if (EVP_PKEY_public_check(ctx) != 1) status = NB_REFUSED;
        else if (EVP_PKEY_encapsulate_deterministic(ctx, ciphertext, &written, shared, &shared_written, randomness, &randomness_len) == 1 &&
                 written == ciphertext_len && shared_written == shared_len) status = NB_DONE;
    }
    EVP_PKEY_CTX_free(ctx);
    EVP_PKEY_free(key);
    return finish(status);
}

int32_t noble_blood_ml_kem_decapsulate(uint32_t size, const uint8_t *seed, size_t seed_len, const uint8_t *ciphertext, size_t ciphertext_len, uint8_t *shared, size_t shared_len) {
    if (shared_len != NB_ML_KEM_SHARED) return NB_FAILED;
    EVP_PKEY *key = ml_kem_key(size, seed, seed_len);
    EVP_PKEY_CTX *ctx = key == NULL ? NULL : EVP_PKEY_CTX_new(key, NULL);
    size_t written = shared_len;
    int ok = ctx != NULL && EVP_PKEY_decapsulate(ctx, shared, &written, ciphertext, ciphertext_len) == 1 && written == shared_len;
    EVP_PKEY_CTX_free(ctx);
    EVP_PKEY_free(key);
    return finish(ok ? NB_DONE : NB_FAILED);
}

static int ml_dsa_of(uint32_t size) {
    switch (size) {
        case 44: return NID_MLDSA44;
        case 65: return NID_MLDSA65;
        case 87: return NID_MLDSA87;
        default: return NID_undef;
    }
}

/* AWS-LC also takes the long secret key of FIPS 204 here, so the length of the seed is checked first. */
int32_t noble_blood_ml_dsa_public_key(uint32_t size, const uint8_t *seed, size_t seed_len, uint8_t *out, size_t out_len) {
    if (seed_len != NB_ML_DSA_SEED) return NB_FAILED;
    EVP_PKEY *key = EVP_PKEY_pqdsa_new_raw_private_key(ml_dsa_of(size), seed, seed_len);
    size_t written = out_len;
    int ok = key != NULL && EVP_PKEY_get_raw_public_key(key, out, &written) == 1 && written == out_len;
    EVP_PKEY_free(key);
    return finish(ok ? NB_DONE : NB_FAILED);
}

/* The pure version with an empty context, because nothing sets another one. Everything here is public. */
int32_t noble_blood_ml_dsa_verify(uint32_t size, const uint8_t *public_key, size_t public_key_len, const uint8_t *message, size_t message_len, const uint8_t *signature, size_t signature_len) {
    int32_t status = NB_FAILED;
    EVP_PKEY *key = EVP_PKEY_pqdsa_new_raw_public_key(ml_dsa_of(size), public_key, public_key_len);
    EVP_MD_CTX *ctx = EVP_MD_CTX_new();
    if (key != NULL && ctx != NULL && EVP_DigestVerifyInit(ctx, NULL, NULL, NULL, key) == 1) {
        status = EVP_DigestVerify(ctx, signature, signature_len, bytes_or_empty(message, message_len), message_len) == 1 ? NB_DONE : NB_REFUSED;
    }
    EVP_MD_CTX_free(ctx);
    EVP_PKEY_free(key);
    return finish(status);
}

/*
 * An RSA key is some of its numbers in the order of RFC 8017: n, e, d, p, q, d mod (p - 1), d mod (q - 1), and the inverse of q
 * modulo p. Each has as many bytes as n. A public key has the first two, and a secret key has all eight.
 */
#define NB_RSA_PUBLIC 2
#define NB_RSA_SECRET 8
#define NB_RSA_MIN_BYTES 256
#define NB_RSA_MAX_BYTES 1024
/* From FIPS 186-5, section A.1.3: the primes differ by more than 2^(nlen/2 - 100). */
#define NB_RSA_CLOSE_BITS 100
#define NB_RSA_SIZE_GAP_BITS 16

/* This does not check the numbers, because a signature would take 1.5 times the time. noble_blood_rsa_check_key does, one time. */
static RSA *read_rsa_key(const uint8_t *numbers, size_t numbers_len, size_t count, size_t each) {
    BIGNUM *n[NB_RSA_SECRET] = {NULL};
    RSA *key = RSA_new();
    int ok = key != NULL && numbers_len == count * each && each >= NB_RSA_MIN_BYTES && each <= NB_RSA_MAX_BYTES;
    for (size_t i = 0; ok && i < count; i++) ok = (n[i] = BN_bin2bn(numbers + i * each, each, NULL)) != NULL;
    ok = ok && BN_num_bytes(n[0]) == each;

    /* Each RSA_set0 takes its numbers, so they are not freed here after that. */
    if (ok && (ok = RSA_set0_key(key, n[0], n[1], n[2]) == 1)) n[0] = n[1] = n[2] = NULL;
    if (ok && count == NB_RSA_SECRET) {
        if ((ok = RSA_set0_factors(key, n[3], n[4]) == 1)) n[3] = n[4] = NULL;
        if (ok && (ok = RSA_set0_crt_params(key, n[5], n[6], n[7]) == 1)) n[5] = n[6] = n[7] = NULL;
    }
    for (size_t i = 0; i < count; i++) BN_clear_free(n[i]);
    if (ok) return key;
    RSA_free(key);
    return NULL;
}

/* Gives how many bytes n has, or NB_REFUSED. It writes the eight numbers, and checks nothing but the format. */
int32_t noble_blood_rsa_read_pkcs8(const uint8_t *der, size_t der_len, uint8_t *out, size_t out_len) {
    int32_t status = NB_REFUSED;
    CBS input;
    CBS_init(&input, bytes_or_empty(der, der_len), der_len);
    EVP_PKEY *pkey = EVP_parse_private_key(&input);
    const RSA *key = pkey != NULL && CBS_len(&input) == 0 && EVP_PKEY_id(pkey) == EVP_PKEY_RSA ? EVP_PKEY_get0_RSA(pkey) : NULL;
    size_t each = key == NULL ? 0 : RSA_size(key);
    if (each >= NB_RSA_MIN_BYTES && each <= NB_RSA_MAX_BYTES && out_len >= NB_RSA_SECRET * each) {
        const BIGNUM *n[NB_RSA_SECRET] = {
            RSA_get0_n(key), RSA_get0_e(key), RSA_get0_d(key), RSA_get0_p(key), RSA_get0_q(key), RSA_get0_dmp1(key), RSA_get0_dmq1(key), RSA_get0_iqmp(key)};
        int ok = 1;
        for (size_t i = 0; ok && i < NB_RSA_SECRET; i++) ok = n[i] != NULL && BN_bn2bin_padded(out + i * each, each, n[i]) == 1;
        if (ok) status = (int32_t)each;
    }
    EVP_PKEY_free(pkey);
    return finish(status);
}

/* RSA_check_key of AWS-LC looks whether the numbers fit together. The rest is what it leaves out: the primes, and how far apart they are. */
int32_t noble_blood_rsa_check_key(const uint8_t *numbers, size_t numbers_len) {
    int32_t status = NB_REFUSED;
    RSA *key = read_rsa_key(numbers, numbers_len, NB_RSA_SECRET, numbers_len / NB_RSA_SECRET);
    BIGNUM *distance = BN_new();
    if (distance == NULL) status = NB_FAILED;
    if (key != NULL && distance != NULL && RSA_check_key(key) == 1) {
        const BIGNUM *p = RSA_get0_p(key), *q = RSA_get0_q(key);
        unsigned p_bits = BN_num_bits(p), q_bits = BN_num_bits(q);
        unsigned gap = p_bits > q_bits ? p_bits - q_bits : q_bits - p_bits;
        int p_is_prime = 0, q_is_prime = 0;
        if (gap > NB_RSA_SIZE_GAP_BITS) status = NB_REFUSED;
        else if (BN_sub(distance, p, q) != 1) status = NB_FAILED;
        else if (BN_num_bits(distance) + NB_RSA_CLOSE_BITS <= RSA_bits(key) / 2) status = NB_REFUSED;
        else if (BN_primality_test(&p_is_prime, p, BN_prime_checks_for_validation, NULL, 1, NULL) != 1 ||
                 BN_primality_test(&q_is_prime, q, BN_prime_checks_for_validation, NULL, 1, NULL) != 1) status = NB_FAILED;
        else status = p_is_prime && q_is_prime ? NB_DONE : NB_REFUSED;
    }
    BN_clear_free(distance);
    RSA_free(key);
    return finish(status);
}

/* The salt of PSS has the length of the hash, and its mask comes from the same hash. */
static int rsa_padding(EVP_PKEY_CTX *ctx, uint32_t padding, const EVP_MD *md) {
    if (padding == 1) return EVP_PKEY_CTX_set_rsa_padding(ctx, RSA_PKCS1_PADDING) == 1;
    return padding == 2 && EVP_PKEY_CTX_set_rsa_padding(ctx, RSA_PKCS1_PSS_PADDING) == 1 &&
           EVP_PKEY_CTX_set_rsa_pss_saltlen(ctx, RSA_PSS_SALTLEN_DIGEST) == 1 && EVP_PKEY_CTX_set_rsa_mgf1_md(ctx, md) == 1;
}

/*
 * AWS-LC draws the salt of PSS here. It also draws the numbers that hide
 * the secret key from the time of a signature. In rsa_default_private_transform, it checks each signature with the public key,
 * and gives none that is wrong.
 */
int32_t noble_blood_rsa_sign(uint32_t padding, uint32_t hash, const uint8_t *numbers, size_t numbers_len, const uint8_t *message, size_t message_len, uint8_t *out, size_t out_len) {
    const EVP_MD *md = hash_of(hash);
    if (md == NULL || numbers_len != NB_RSA_SECRET * out_len) return NB_FAILED;
    int32_t status = NB_REFUSED;
    size_t written = out_len;
    RSA *key = read_rsa_key(numbers, numbers_len, NB_RSA_SECRET, out_len);
    EVP_PKEY *pkey = EVP_PKEY_new();
    EVP_MD_CTX *ctx = EVP_MD_CTX_new();
    EVP_PKEY_CTX *pkey_ctx = NULL;
    if (key != NULL && pkey != NULL && ctx != NULL && EVP_PKEY_set1_RSA(pkey, key) == 1 && EVP_DigestSignInit(ctx, &pkey_ctx, md, NULL, pkey) == 1 &&
        rsa_padding(pkey_ctx, padding, md) && EVP_DigestSign(ctx, out, &written, bytes_or_empty(message, message_len), message_len) == 1 && written == out_len) {
        status = NB_DONE;
    }
    EVP_MD_CTX_free(ctx);
    EVP_PKEY_free(pkey);
    RSA_free(key);
    if (status != NB_DONE) OPENSSL_cleanse(out, out_len);
    return finish(status);
}

/* Everything here is public. */
int32_t noble_blood_rsa_verify(uint32_t padding, uint32_t hash, const uint8_t *numbers, size_t numbers_len, const uint8_t *message, size_t message_len, const uint8_t *signature, size_t signature_len) {
    const EVP_MD *md = hash_of(hash);
    if (md == NULL || numbers_len != NB_RSA_PUBLIC * signature_len) return NB_FAILED;
    int32_t status = NB_FAILED;
    RSA *key = read_rsa_key(numbers, numbers_len, NB_RSA_PUBLIC, signature_len);
    EVP_PKEY *pkey = EVP_PKEY_new();
    EVP_MD_CTX *ctx = EVP_MD_CTX_new();
    EVP_PKEY_CTX *pkey_ctx = NULL;
    if (key != NULL && pkey != NULL && ctx != NULL && EVP_PKEY_set1_RSA(pkey, key) == 1 && EVP_DigestVerifyInit(ctx, &pkey_ctx, md, NULL, pkey) == 1 &&
        rsa_padding(pkey_ctx, padding, md)) {
        status = EVP_DigestVerify(ctx, signature, signature_len, bytes_or_empty(message, message_len), message_len) == 1 ? NB_DONE : NB_REFUSED;
    }
    EVP_MD_CTX_free(ctx);
    EVP_PKEY_free(pkey);
    RSA_free(key);
    return finish(status);
}
