<?php

declare(strict_types=1);

namespace App\Infrastructure\Http\RateLimit;

use Psr\Cache\CacheItemPoolInterface;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;

/**
 * Fixed-window limiter for the public shop endpoints, keyed by client IP (trusted proxies resolve the
 * real address). Approximate by design: it slows down scripts placing fake orders, nothing more.
 */
final class PublicRateLimiter
{
    public function __construct(private CacheItemPoolInterface $cache)
    {
    }

    public function consume(string $bucket, ?string $clientIp, int $limit, int $windowSeconds): void
    {
        $window = intdiv(time(), $windowSeconds);
        $item = $this->cache->getItem(sprintf('rl_%s_%s_%d', $bucket, hash('sha256', $clientIp ?? 'unknown'), $window));
        $count = $item->isHit() ? (int) $item->get() : 0;

        if ($count >= $limit) {
            throw new TooManyRequestsHttpException($windowSeconds, 'Trop de tentatives. Réessayez dans quelques minutes.');
        }

        $item->set($count + 1);
        $item->expiresAfter($windowSeconds);
        $this->cache->save($item);
    }
}
